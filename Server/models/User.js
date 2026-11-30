import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['super_admin', 'admin_staff', 'vendor', 'customer', 'delivery_agent'], default: 'customer', index: true },
  status: { type: String, enum: ['pending_review', 'active', 'suspended'], default: 'active', index: true },
  vendorProfile: { storeName: String, phone: String, description: String },
  permissions: { type: [String], default: [] },
}, { timestamps: true });

export default mongoose.model('User', userSchema);
