import * as groupService from '../services/group.service.js';

export async function listGroups(req, res) {
  const groups = await groupService.listGroups(req.userId);
  res.json({ groups });
}

export async function createGroup(req, res) {
  const group = await groupService.createGroup(req.userId, req.validated.body);
  res.status(201).json({ group });
}

/** loadGroup has already fetched the group and checked ownership. */
export function getGroup(req, res) {
  res.json({ group: req.group });
}

export async function getSummary(req, res) {
  const summary = await groupService.getGroupSummary(req.group);
  res.json({ summary });
}

export async function updateGroup(req, res) {
  const group = await groupService.updateGroup(req.group, req.validated.body);
  res.json({ group });
}

export async function deleteGroup(req, res) {
  await groupService.deleteGroup(req.group);
  res.status(204).end();
}

export async function addMember(req, res) {
  const group = await groupService.addMember(req.group, req.validated.body.name);
  res.status(201).json({ group });
}

export async function removeMember(req, res) {
  const group = await groupService.removeMember(req.group, req.validated.params.memberId);
  res.json({ group });
}
