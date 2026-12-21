import * as settlementService from '../services/settlement.service.js';

export async function listSettlements(req, res) {
  const settlements = await settlementService.listSettlements(req.group);
  res.json({ settlements });
}

export async function createSettlement(req, res) {
  const settlement = await settlementService.createSettlement(req.group, req.validated.body, req.userId);
  res.status(201).json({ settlement });
}

export async function deleteSettlement(req, res) {
  await settlementService.deleteSettlement(req.group, req.validated.params.settlementId);
  res.status(204).end();
}
