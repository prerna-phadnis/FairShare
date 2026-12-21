import mongoose from 'mongoose';
import { CURRENCIES, MAX_MEMBERS_PER_GROUP } from '../config/constants.js';
import { toJSONPlugin } from './plugins/toJSON.js';

/** A member is a participant in the group's expenses; they do not need an account. */
const memberSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
});
memberSchema.plugin(toJSONPlugin);

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 200, default: '' },
    currency: { type: String, enum: CURRENCIES, default: 'INR' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    members: {
      type: [memberSchema],
      validate: {
        validator: (members) => members.length >= 1 && members.length <= MAX_MEMBERS_PER_GROUP,
        message: `A group needs between 1 and ${MAX_MEMBERS_PER_GROUP} members`,
      },
    },
  },
  { timestamps: true },
);

groupSchema.plugin(toJSONPlugin);

groupSchema.methods.hasMember = function hasMember(memberId) {
  return this.members.some((member) => member._id.equals(memberId));
};

export const Group = mongoose.model('Group', groupSchema);
