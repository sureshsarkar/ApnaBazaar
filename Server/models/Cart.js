import mongoose from 'mongoose';

const cartSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  items: [{ product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true }, quantity: { type: Number, min: 1, max: 99, required: true } }],
}, { timestamps: true });

export default mongoose.model('Cart', cartSchema);
