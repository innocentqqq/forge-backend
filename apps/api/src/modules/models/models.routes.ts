import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/error';
import {
  createModel,
  deleteUserModel,
  getModel,
  getUploadUrl,
  listUserModels,
} from './models.controller';

const router = Router();

router.use(requireAuth);

router.post('/upload-url', asyncHandler(getUploadUrl));
router.get('/', asyncHandler(listUserModels));
router.post('/', asyncHandler(createModel));
router.get('/:id', asyncHandler(getModel));
router.delete('/:id', asyncHandler(deleteUserModel));

export default router;
