import { Request, Response, NextFunction } from 'express';
import { prisma, logger } from '@ecommerce/infrastructure';

const auditedFields = ['name', 'slug', 'price', 'status', 'role', 'isActive', 'quantity', 'notes', 'action', 'reason'];

export function auditAdminAction(action: string, entity: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const sendJson = res.json.bind(res);
    res.json = ((body: any) => {
      if (res.statusCode >= 400 || body?.success === false) return sendJson(body);

      const entityId = req.params.id || req.params.refundId || body?.data?.[entity.toLowerCase()]?.id || body?.data?.id;
      const newValues = Object.fromEntries(
        auditedFields
          .filter((field) => Object.prototype.hasOwnProperty.call(req.body || {}, field))
          .map((field) => [field, req.body[field]])
      );
      void prisma.auditLog.create({
        data: {
          userId: req.user?.id,
          action,
          entity,
          entityId: entityId || 'unknown',
          newValues: Object.keys(newValues).length ? newValues : undefined,
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        },
      }).catch((error: unknown) => {
        logger.error('Failed to write audit log', { action, entity, errorType: error instanceof Error ? error.name : 'UnknownError' });
      }).finally(() => sendJson(body));
      return res;
    }) as Response['json'];
    next();
  };
}
