import { Router } from 'express';
import { chatRequestSchema } from '@ecommerce/validation';
import { asyncHandler } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';
import { chatService } from '../modules/chat/chat.service';

export const chatRoutes = Router();

chatRoutes.post('/', validateBody(chatRequestSchema), asyncHandler(async (req, res) => {
  const message = await chatService.reply(req.body.messages);
  res.json({ success: true, data: { message: { role: 'assistant', content: message } } });
}));
