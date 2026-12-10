import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/error';
import {
  createModel,
  deleteUserModel,
  generateModel,
  getModel,
  getUploadUrl,
  listUserModels,
} from './models.controller';

const router = Router();

router.use(requireAuth);

router.post('/upload-url', asyncHandler(getUploadUrl));
router.post('/generate', asyncHandler(generateModel));
router.get('/', asyncHandler(listUserModels));
router.post('/', asyncHandler(createModel));
router.get('/:id', asyncHandler(getModel));
router.delete('/:id', asyncHandler(deleteUserModel));

export default router;
