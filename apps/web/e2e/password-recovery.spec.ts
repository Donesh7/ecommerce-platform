import { expect, request, test } from '@playwright/test';
import { csrfHeaders } from './helpers/auth';

const apiOrigin = 'http://127.0.0.1:3001';
const mailpitOrigin = 'http://127.0.0.1:8025';

test('customer resets a password from the Mailpit email and can sign in', async ({ page }) => {
  const email = `password-reset-e2e-${Date.now()}@example.test`;
  const oldPassword = 'OldPassword!2026';
  const newPassword = 'NewSecurePass!2026';
  const api = await request.newContext({ baseURL: apiOrigin });
  const mailpit = await request.newContext({ baseURL: mailpitOrigin });

  try {
    const registration = await api.post('/api/v1/auth/register', {
      headers: await csrfHeaders(api),
      data: {
        email,
        password: oldPassword,
        firstName: 'Reset',
        lastName: 'Customer',
        phone: `+1555${String(Date.now()).slice(-7)}`,
      },
    });
    expect(registration.status(), await registration.text()).toBe(201);

    await page.goto('/forgot-password');
    await page.getByLabel('Email Address').fill(email);
    await page.getByRole('button', { name: 'Send Reset Link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

    let resetToken: string | undefined;
    for (let attempt = 0; attempt < 30 && !resetToken; attempt += 1) {
      const inboxResponse = await mailpit.get('/api/v1/messages');
      if (inboxResponse.ok()) {
        const inbox = await inboxResponse.json() as { messages?: Array<{ ID?: string }> };
        const matchingMessage = inbox.messages?.find(message => JSON.stringify(message).includes(email));
        if (matchingMessage?.ID) {
          const detailResponse = await mailpit.get(`/api/v1/message/${encodeURIComponent(matchingMessage.ID)}`);
          if (detailResponse.ok()) {
            resetToken = JSON.stringify(await detailResponse.json()).match(/reset-password\?token=([a-f0-9]{64})/i)?.[1];
          }
        }
      }
      if (!resetToken) await new Promise(resolve => setTimeout(resolve, 100));
    }
    expect(resetToken, 'Mailpit should receive the password reset email').toBeDefined();

    await page.goto(`/reset-password?token=${resetToken}`);
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm new password', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Save new password' }).click();
    await expect(page.getByText('Your password has been updated. You can now sign in with it.')).toBeVisible();

    await page.getByRole('link', { name: 'Go to sign in' }).click();
    await page.getByLabel('Email Address').fill(email);
    await page.getByPlaceholder('Enter your password').fill(newPassword);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL('http://127.0.0.1:5174/');
    const accessCookie = (await page.context().cookies(apiOrigin)).find(cookie => cookie.name === 'access_token');
    expect(accessCookie?.httpOnly).toBe(true);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('access_token'))).toBeNull();
  } finally {
    await api.dispose();
    await mailpit.dispose();
  }
});
