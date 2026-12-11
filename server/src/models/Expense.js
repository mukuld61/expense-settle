import mongoose from 'mongoose';

export const CATEGORIES = ['food', 'travel', 'stay', 'shopping', 'entertainment', 'utilities', 'rent', 'other'];

const splitSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, required: true },
    amount: { type: Number, required: true, min: 0 }, // paise
    value: { type: Number, default: null }, // raw input (percent / shares / rupees) for re-editing
  },
  { _id: false }
);

const expenseSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    description: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, required: true, min: 1 }, // paise
    category: { type: String, enum: CATEGORIES, default: 'other' },
    date: { type: Date, default: Date.now },
    paidBy: { type: mongoose.Schema.Types.ObjectId, required: true }, // member id
    splitType: { type: String, enum: ['equal', 'exact', 'percentage', 'shares'], default: 'equal' },
    splits: { type: [splitSchema], validate: (v) => v.length > 0 },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

expenseSchema.index({ group: 1, date: -1, _id: -1 }); // list + pagination
expenseSchema.index({ group: 1, category: 1 });
expenseSchema.index({ group: 1, paidBy: 1 });

export default mongoose.model('Expense', expenseSchema);
