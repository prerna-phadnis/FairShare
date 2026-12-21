import mongoose from 'mongoose';
import { MAX_AMOUNT_MINOR } from '../config/constants.js';
import { toJSONPlugin } from './plugins/toJSON.js';

const { ObjectId } = mongoose.Schema.Types;

/** A repayment between two members ("Asha paid Rohan ₹500"), which moves their balances. */
const settlementSchema = new mongoose.Schema(
  {
    group: { type: ObjectId, ref: 'Group', required: true },
    from: { type: ObjectId, required: true },
    to: { type: ObjectId, required: true },
    amount: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_AMOUNT_MINOR,
      validate: { validator: Number.isInteger, message: 'Amounts are stored as whole paise/cents' },
    },
    date: { type: Date, required: true },
    note: { type: String, trim: true, maxlength: 100, default: '' },
    createdBy: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

settlementSchema.index({ group: 1, date: -1 });
settlementSchema.plugin(toJSONPlugin);

export const Settlement = mongoose.model('Settlement', settlementSchema);
