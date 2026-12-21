import { Router } from 'express';
import * as settlementController from '../controllers/settlement.controller.js';
import { validate } from '../middleware/validate.js';
import { settlementBodySchema, settlementParamsSchema } from '../validators/settlement.validators.js';

/** Mounted at /api/groups/:groupId/settlements after requireAuth and loadGroup (see group.routes.js). */
export const settlementRouter = Router({ mergeParams: true });

settlementRouter.get('/', settlementController.listSettlements);
settlementRouter.post('/', validate({ body: settlementBodySchema }), settlementController.createSettlement);
settlementRouter.delete(
  '/:settlementId',
  validate({ params: settlementParamsSchema }),
  settlementController.deleteSettlement,
);
