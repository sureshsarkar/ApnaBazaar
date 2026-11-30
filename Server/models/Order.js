import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  name: { type: String, required: true },
  sku: { type: String, default: '' },
  quantity: { type: Number, min: 1, required: true },
  unitPrice: { type: Number, min: 0, required: true },
  lineTotal: { type: Number, min: 0, required: true },
}, { _id: true });

const timelineSchema = new mongoose.Schema({ status: String, note: String, actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, at: { type: Date, default: Date.now } }, { _id: false });

const orderSchema = new mongoose.Schema({
  orderNo: { type: String, required: true, unique: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  idempotencyKey: { type: String },
  items: { type: [orderItemSchema], required: true },
  vendorOrders: [{ vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, status: { type: String, default: 'confirmed' }, itemIds: [mongoose.Schema.Types.ObjectId] }],
  address: { name: String, phone: String, line1: String, line2: String, city: String, state: String, postalCode: String, country: { type: String, default: 'India' } },
  subtotal: { type: Number, min: 0, required: true },
  shipping: { type: Number, min: 0, default: 0 },
  total: { type: Number, min: 0, required: true },
  paymentMethod: { type: String, enum: ['cod'], default: 'cod' },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'refunded'], default: 'pending' },
  status: { type: String, enum: ['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'return_requested', 'returned', 'refunded'], default: 'confirmed', index: true },
  timeline: { type: [timelineSchema], default: [] },
}, { timestamps: true });

orderSchema.index({ customer: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } }, name: 'customer_idempotency_key_unique' });
orderSchema.index({ createdAt: -1, status: 1 });
export default mongoose.model('Order', orderSchema);
