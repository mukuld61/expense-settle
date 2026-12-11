import mongoose from 'mongoose';

// A "member" is a person inside a group. It may be linked to a registered user
// (`user`) or be a guest (name only) who can be linked later by email.
const memberSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  email: { type: String, lowercase: true, trim: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  role: { type: String, enum: ['admin', 'member'], default: 'member' },
});

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    members: { type: [memberSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

groupSchema.index({ 'members.user': 1 });
groupSchema.index({ 'members.email': 1 });

export default mongoose.model('Group', groupSchema);
