import mongoose from 'mongoose';

const returnRequestSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  items: [{ orderItem: { type: mongoose.Schema.Types.ObjectId, required: true }, product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true }, name: String, quantity: { type: Number, min: 1, required: true } }],
  reason: { type: String, enum: ['damaged','wrong_item','missing_item','quality_issue','other'], required: true },
  details: { type: String, maxlength: 1500, default: '' },
  status: { type: String, enum: ['requested','approved','rejected','received','refund_processing','refunded'], default: 'requested', index: true },
  reviewNote: { type: String, maxlength: 1000, default: '' },
  refundReference: { type: String, maxlength: 120, default: '' },
  timeline: [{ status: String, note: String, actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, at: { type: Date, default: Date.now } }],
}, { timestamps: true });

returnRequestSchema.index({ order: 1, customer: 1 }, { unique: true });
export default mongoose.model('ReturnRequest', returnRequestSchema);
