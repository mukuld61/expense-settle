import mongoose from 'mongoose';

const settlementSchema = new mongoose.Schema(
  {
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
    from: { type: mongoose.Schema.Types.ObjectId, required: true }, // member who paid
    to: { type: mongoose.Schema.Types.ObjectId, required: true }, // member who received
    amount: { type: Number, required: true, min: 1 }, // paise
    note: { type: String, trim: true, maxlength: 200, default: '' },
    date: { type: Date, default: Date.now },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

settlementSchema.index({ group: 1, date: -1 });

export default mongoose.model('Settlement', settlementSchema);
