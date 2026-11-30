import mongoose from 'mongoose';

const variantSchema = new mongoose.Schema({
  sku: { type: String, trim: true },
  attributes: { type: Map, of: String, default: {} },
  price: { type: Number, min: 0, required: true },
  stock: { type: Number, min: 0, default: 0 },
}, { _id: true });

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 180 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  description: { type: String, default: '' },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', index: true },
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', index: true },
  sku: { type: String, trim: true, unique: true, sparse: true },
  price: { type: Number, min: 0, required: true },
  compareAtPrice: { type: Number, min: 0 },
  stock: { type: Number, min: 0, default: 0 },
  images: { type: [String], default: [] },
  attributes: { type: Map, of: mongoose.Schema.Types.Mixed, default: {} },
  variants: { type: [variantSchema], default: [] },
  status: { type: String, enum: ['draft', 'pending', 'active', 'rejected', 'archived'], default: 'pending', index: true },
}, { timestamps: true });

productSchema.index({ status: 1, createdAt: -1 });
productSchema.index({ name: 'text', description: 'text' });
export default mongoose.model('Product', productSchema);
