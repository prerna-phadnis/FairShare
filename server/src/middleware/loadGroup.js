import { Group } from '../models/Group.js';
import { ApiError } from '../utils/ApiError.js';
import { isObjectId } from '../utils/objectId.js';

/**
 * Load the :groupId group owned by the current user onto req.group.
 * Groups belonging to someone else return 404, not 403, so ids of other users' groups are not revealed.
 */
export async function loadGroup(req, _res, next) {
  const { groupId } = req.params;
  if (!isObjectId(groupId)) throw ApiError.notFound('Group not found');

  const group = await Group.findOne({ _id: groupId, owner: req.userId });
  if (!group) throw ApiError.notFound('Group not found');

  req.group = group;
  next();
}
