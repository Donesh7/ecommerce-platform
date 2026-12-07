// Address Controller

import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { addressService } from './address.service';
import { NotFoundError } from '@ecommerce/shared-types';

export const addressController = {
  // List user addresses
  listAddresses: asyncHandler(async (req: Request, res: Response) => {
    const addresses = await addressService.listAddresses(req.user!.id);
    res.json({ success: true, data: { addresses } });
  }),

  // Get address by ID
  getAddress: asyncHandler(async (req: Request, res: Response) => {
    const address = await addressService.getAddress(req.user!.id, req.params.id);
    if (!address) {
      throw new NotFoundError('Address', req.params.id);
    }
    res.json({ success: true, data: { address } });
  }),

  // Create address
  createAddress: asyncHandler(async (req: Request, res: Response) => {
    const address = await addressService.createAddress(req.user!.id, req.body);
    res.status(201).json({ success: true, data: { address } });
  }),

  // Update address
  updateAddress: asyncHandler(async (req: Request, res: Response) => {
    const address = await addressService.updateAddress(req.user!.id, req.params.id, req.body);
    res.json({ success: true, data: { address } });
  }),

  // Delete address
  deleteAddress: asyncHandler(async (req: Request, res: Response) => {
    await addressService.deleteAddress(req.user!.id, req.params.id);
    res.json({ success: true, message: 'Address deleted successfully' });
  }),

  // Set default address
  setDefault: asyncHandler(async (req: Request, res: Response) => {
    const address = await addressService.setDefault(req.user!.id, req.params.id);
    res.json({ success: true, data: { address } });
  }),
};