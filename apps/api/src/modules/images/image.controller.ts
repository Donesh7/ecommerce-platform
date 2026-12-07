import type { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { imageService } from './image.service';

export const imageController = {
  upload: asyncHandler(async (req: Request, res: Response) => {
    const image = await imageService.upload(req);
    res.status(201).json({ success: true, data: { image } });
  }),
};
