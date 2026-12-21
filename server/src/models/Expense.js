import mongoose from 'mongoose';
import { SPLIT_TYPES } from '../../../shared/split.js';
import { CATEGORIES, MAX_AMOUNT_MINOR } from '../config/constants.js';
import { toJSONPlugin } from './plugins/toJSON.js';

const { ObjectId } = mongoose.Schema.Types;

const minorUnits = {
  type: Number,
  required: true,
  validate: { validator: Number.isInteger, message: 'Amounts are stored as whole paise/cents' },
};

/** One member's share of an expense, always stored as a resolved amount. */
const shareSchema = new mongoose.Schema(
  {
    member: { type: ObjectId, required: true },
    amount: { ...minorUnits, min: 0 },
    percentage: { type: Number, min: 0, max: 100 },
  },
  { _id: false },
);

const expenseSchema = new mongoose.Schema(
  {
    group: { type: ObjectId, ref: 'Group', required: true },
    description: { type: String, required: true, trim: true, maxlength: 100 },
    amount: { ...minorUnits, min: 1, max: MAX_AMOUNT_MINOR },
    category: { type: String, enum: CATEGORIES, default: 'other' },
    paidBy: { type: ObjectId, required: true },
    splitType: { type: String, enum: SPLIT_TYPES, required: true },
    splits: {
      type: [shareSchema],
      validate: {
        // Last line of defence: the service computes shares, but never persist a split that doesn't add up.
        validator(splits) {
          return splits.length > 0 && splits.reduce((total, split) => total + split.amount, 0) === this.amount;
        },
        message: 'Split shares must add up to the expense amount',
      },
    },
    date: { type: Date, required: true },
    createdBy: { type: ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

expenseSchema.index({ group: 1, date: -1, createdAt: -1 });
expenseSchema.plugin(toJSONPlugin);

export const Expense = mongoose.model('Expense', expenseSchema);
