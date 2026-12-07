import 'dotenv/config';
import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import { hash } from '@node-rs/argon2';
import { emailSchema, passwordSchema } from '@ecommerce/validation';
import { permissionDefinitions, roleDescriptions, rolePermissionNames } from './role-permissions';

const prisma = new PrismaClient();
const confirmationPhrase = 'CREATE_INITIAL_SUPER_ADMIN';

function requiredValue(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`${key} is required for this one-time command.`);
  return value;
}

function validateBootstrapConfiguration() {
  if (process.env.NODE_ENV !== 'production') {
    throw new Error('This command is restricted to NODE_ENV=production.');
  }
  if (process.env.BOOTSTRAP_SUPER_ADMIN_CONFIRM !== confirmationPhrase) {
    throw new Error(`Set BOOTSTRAP_SUPER_ADMIN_CONFIRM=${confirmationPhrase} to confirm the one-time bootstrap.`);
  }

  const databaseUrl = requiredValue('DATABASE_URL');
  const database = new URL(databaseUrl);
  const host = database.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (database.protocol !== 'mysql:' || host === 'localhost' || host === '::1' || host === '0.0.0.0' || /^127(?:\.\d{1,3}){3}$/.test(host)) {
    throw new Error('Refusing bootstrap: DATABASE_URL must point to a remote MySQL database.');
  }

  const email = emailSchema.safeParse(requiredValue('BOOTSTRAP_SUPER_ADMIN_EMAIL'));
  if (!email.success) throw new Error('BOOTSTRAP_SUPER_ADMIN_EMAIL must be a valid email address.');
  const emailDomain = email.data.split('@').at(-1) || '';
  if (['example.com', 'example.net', 'example.org', 'example.test', 'localhost'].includes(emailDomain)) {
    throw new Error('Use a real administrator email address, not a reserved example domain.');
  }

  const password = requiredValue('BOOTSTRAP_SUPER_ADMIN_PASSWORD');
  if (password.length < 20 || !passwordSchema.safeParse(password).success || /\b(password|secret|changeme|change-me|example|default|demo|test)\b/i.test(password)) {
    throw new Error('BOOTSTRAP_SUPER_ADMIN_PASSWORD must be a unique, non-placeholder password with at least 20 characters and the required character classes.');
  }

  const firstName = process.env.BOOTSTRAP_SUPER_ADMIN_FIRST_NAME?.trim() || 'Store';
  const lastName = process.env.BOOTSTRAP_SUPER_ADMIN_LAST_NAME?.trim() || 'Administrator';
  if (!firstName || firstName.length > 50 || !lastName || lastName.length > 50) {
    throw new Error('Administrator name values must be between 1 and 50 characters.');
  }

  return { email: email.data, password, firstName, lastName };
}

async function main() {
  const bootstrap = validateBootstrapConfiguration();
  const passwordHash = await hash(bootstrap.password, { memoryCost: 65536, timeCost: 3, parallelism: 4 });

  await prisma.$transaction(async (tx) => {
    const lockRows = await tx.$queryRaw<Array<{ acquired: bigint | number }>>`SELECT GET_LOCK('ecommerce_initial_super_admin', 10) AS acquired`;
    if (Number(lockRows[0]?.acquired) !== 1) {
      throw new Error('Could not acquire the one-time administrator bootstrap lock; retry after checking for another running bootstrap.');
    }

    try {
      const existingSuperAdmin = await tx.user.findFirst({
        where: {
          OR: [
            { role: UserRole.SUPER_ADMIN },
            { userRoles: { some: { role: { name: UserRole.SUPER_ADMIN } } } },
          ],
        },
        select: { id: true },
      });
      if (existingSuperAdmin) throw new Error('A super-admin account already exists; refusing to create another.');

      const existingAdmin = await tx.user.findFirst({
        where: {
          OR: [
            { role: UserRole.ADMIN },
            { userRoles: { some: { role: { name: UserRole.ADMIN } } } },
          ],
        },
        select: { id: true },
      });
      if (existingAdmin) throw new Error('An administrator account already exists; inspect the current role permissions and bootstrap manually instead.');

      const existingEmail = await tx.user.findUnique({ where: { email: bootstrap.email }, select: { id: true } });
      if (existingEmail) throw new Error('The requested administrator email is already registered; refusing to promote or overwrite it.');

      const roles = new Map<UserRole, string>();
      for (const roleName of Object.values(UserRole)) {
        const role = await tx.role.upsert({
          where: { name: roleName },
          update: {},
          create: { name: roleName, description: roleDescriptions[roleName] },
        });
        roles.set(roleName, role.id);
      }

      const permissionIds = new Map<string, string>();
      for (const permission of permissionDefinitions) {
        const record = await tx.permission.upsert({
          where: { name: permission.name },
          update: {},
          create: permission,
        });
        permissionIds.set(permission.name, record.id);
      }

      for (const roleName of Object.values(UserRole)) {
        for (const permissionName of rolePermissionNames[roleName]) {
          const roleId = roles.get(roleName)!;
          const permissionId = permissionIds.get(permissionName)!;
          await tx.rolePermission.upsert({
            where: { roleId_permissionId: { roleId, permissionId } },
            update: {},
            create: { roleId, permissionId },
          });
        }
      }

      const superAdminRoleId = roles.get(UserRole.SUPER_ADMIN)!;
      const user = await tx.user.create({
        data: {
          email: bootstrap.email,
          passwordHash,
          firstName: bootstrap.firstName,
          lastName: bootstrap.lastName,
          role: UserRole.SUPER_ADMIN,
          status: UserStatus.ACTIVE,
          emailVerified: true,
        },
      });
      await tx.userRoleRelation.create({ data: { userId: user.id, roleId: superAdminRoleId } });

      console.log(`Created the initial super-admin account for ${bootstrap.email}. Remove the one-time bootstrap variables now.`);
    } finally {
      await tx.$queryRaw`SELECT RELEASE_LOCK('ecommerce_initial_super_admin')`;
    }
  }, { timeout: 30_000 });
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Administrator bootstrap failed.');
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
