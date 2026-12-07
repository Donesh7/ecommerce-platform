// Address Routes

import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import { authMiddleware } from '../middleware/auth';
import { createAddressSchema, updateAddressSchema } from '@ecommerce/validation';
import { validateBody, validateParams } from '../middleware/validate';
import { addressController } from '../modules/addresses/address.controller';
import { uuidSchema } from '@ecommerce/validation';

export const addressRoutes = Router();

// All address routes require authentication
addressRoutes.use(authMiddleware);

// ============================================
// Address Routes
// ============================================

// List user addresses
addressRoutes.get('/', asyncHandler(addressController.listAddresses));

// Get address by ID
addressRoutes.get('/:id', validateParams(uuidSchema), asyncHandler(addressController.getAddress));

// Create address
addressRoutes.post('/', validateBody(createAddressSchema), asyncHandler(addressController.createAddress));

// Update address
addressRoutes.patch('/:id', validateParams(uuidSchema), validateBody(updateAddressSchema), asyncHandler(addressController.updateAddress));

// Delete address
addressRoutes.delete('/:id', validateParams(uuidSchema), asyncHandler(addressController.deleteAddress));

// Set default address
addressRoutes.post('/:id/default', validateParams(uuidSchema), asyncHandler(addressController.setDefault));