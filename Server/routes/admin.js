import { Router } from 'express';
import Category from '../models/Category.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import Order from '../models/Order.js';
import ReturnRequest from '../models/ReturnRequest.js';
import { allowRoles, requireAuth, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, allowRoles('super_admin', 'admin_staff'));

router.get('/dashboard', requirePermission('dashboard.view'), async (_req, res, next) => {
  try {
    const [products, activeProducts, categories, vendors, customers, lowStock, orderCount, sales] = await Promise.all([
      Product.countDocuments(), Product.countDocuments({ status: 'active' }), Category.countDocuments({ status: 'active' }),
      User.countDocuments({ role: 'vendor', status: 'active' }), User.countDocuments({ role: 'customer', status: 'active' }),
      Product.countDocuments({ status: 'active', stock: { $lte: 5 } }),
      Order.countDocuments(), Order.aggregate([{ $match: { status: 'delivered' } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
    ]);
    res.json({ success: true, data: { grossSales: sales[0]?.total || 0, orders: orderCount, vendors, customers, products, activeProducts, categories, lowStock } });
  } catch (error) { next(error); }
});

router.get('/categories', requirePermission('categories.view'), async (_req, res, next) => {
  try { res.json({ success: true, data: await Category.find().sort({ displayOrder: 1, name: 1 }).lean() }); }
  catch (error) { next(error); }
});
router.post('/categories', requirePermission('categories.create'), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const slug = String(req.body.slug || name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!name || !slug) return res.status(400).json({ success: false, message: 'Category name is required' });
    const category = await Category.create({ name, slug, description: String(req.body.description || '').slice(0, 2000), parent: req.body.parent || null, status: req.body.status === 'inactive' ? 'inactive' : 'active' });
    res.status(201).json({ success: true, data: category });
  } catch (error) { if (error.code === 11000) return res.status(409).json({ success: false, message: 'That category slug is already in use' }); next(error); }
});
router.patch('/categories/:id', requirePermission('categories.update'), async (req, res, next) => {
  try {
    const updates = {};
    for (const key of ['name', 'description', 'parent', 'image', 'displayOrder', 'status']) if (req.body[key] !== undefined) updates[key] = req.body[key];
    if (req.body.slug !== undefined) updates.slug = String(req.body.slug).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const category = await Category.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    res.json({ success: true, data: category });
  } catch (error) { if (error.code === 11000) return res.status(409).json({ success: false, message: 'That category slug is already in use' }); next(error); }
});
router.delete('/categories/:id', requirePermission('categories.delete'), async (req, res, next) => {
  try {
    if (await Product.exists({ category: req.params.id })) return res.status(409).json({ success: false, message: 'This category still has products. Archive it instead.' });
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    res.json({ success: true, data: { id: category.id } });
  } catch (error) { next(error); }
});

router.get('/products', requirePermission('products.view'), async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1), limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.search) filter.$text = { $search: String(req.query.search).slice(0, 100) };
    const [items, total] = await Promise.all([Product.find(filter).populate('category', 'name').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(), Product.countDocuments(filter)]);
    res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});
router.post('/products', requirePermission('products.create'), async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const slug = String(req.body.slug || name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const price = Number(req.body.price), stock = Math.max(0, Number(req.body.stock) || 0);
    if (!name || !slug || !Number.isFinite(price) || price < 0) return res.status(400).json({ success: false, message: 'Product name and a valid price are required' });
    const product = await Product.create({ name, slug, description: String(req.body.description || ''), category: req.body.category || undefined, sku: String(req.body.sku || '').trim() || undefined, price, compareAtPrice: req.body.compareAtPrice ? Number(req.body.compareAtPrice) : undefined, stock, images: Array.isArray(req.body.images) ? req.body.images.slice(0, 10) : [], status: ['draft', 'pending', 'active', 'archived'].includes(req.body.status) ? req.body.status : 'pending' });
    res.status(201).json({ success: true, data: product });
  } catch (error) { if (error.code === 11000) return res.status(409).json({ success: false, message: 'That product slug or SKU is already in use' }); next(error); }
});
router.patch('/products/:id', requirePermission('products.update'), async (req, res, next) => {
  try {
    const updates = {};
    for (const key of ['name', 'description', 'category', 'sku', 'price', 'compareAtPrice', 'stock', 'images', 'status', 'attributes', 'variants']) if (req.body[key] !== undefined) updates[key] = req.body[key];
    if (req.body.slug !== undefined) updates.slug = String(req.body.slug).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const product = await Product.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true }).populate('category', 'name');
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, data: product });
  } catch (error) { if (error.code === 11000) return res.status(409).json({ success: false, message: 'That product slug or SKU is already in use' }); next(error); }
});
router.delete('/products/:id', requirePermission('products.delete'), async (req, res, next) => {
  try {
    const product = await Product.findByIdAndUpdate(req.params.id, { status: 'archived' }, { new: true });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, data: product });
  } catch (error) { next(error); }
});

router.get('/vendors', requirePermission('vendors.view'), async (req, res, next) => {
  try {
    const status = ['pending_review','active','suspended'].includes(req.query.status) ? req.query.status : 'pending_review';
    const vendors = await User.find({ role: 'vendor', status }).select('name email status vendorProfile createdAt').sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: vendors });
  } catch (error) { next(error); }
});
router.patch('/vendors/:id/status', requirePermission('vendors.approve'), async (req, res, next) => {
  try {
    const status = String(req.body.status || '');
    if (!['active','suspended'].includes(status)) return res.status(400).json({ success: false, message: 'Vendor status must be active or suspended' });
    const vendor = await User.findOneAndUpdate({ _id: req.params.id, role: 'vendor' }, { status }, { new: true }).select('name email status vendorProfile');
    if (!vendor) return res.status(404).json({ success: false, message: 'Vendor application not found' });
    res.json({ success: true, data: vendor });
  } catch (error) { next(error); }
});

router.get('/orders', requirePermission('orders.view'), async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1), limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const filter = req.query.status ? { status: req.query.status } : {};
    const [items, total] = await Promise.all([Order.find(filter).populate('customer', 'name email').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(), Order.countDocuments(filter)]);
    res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});
router.patch('/orders/:id/status', requirePermission('orders.update'), async (req, res, next) => {
  try {
    const status = String(req.body.status || '');
    if (!['processing','packed','shipped','out_for_delivery','delivered','cancelled'].includes(status)) return res.status(400).json({ success: false, message: 'Invalid order status' });
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (order.status === 'cancelled' || order.status === 'delivered' || order.status === 'refunded') return res.status(409).json({ success: false, message: 'This order can no longer be changed' });
    const session = await Order.startSession();
    try {
      await session.withTransaction(async () => {
        const current = await Order.findById(order.id).session(session);
        if (status === 'cancelled') for (const item of current.items) await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
        current.status = status;
        current.timeline.push({ status, note: `Admin updated order to ${status}`, actor: req.user.id });
        await current.save({ session });
      });
    } finally { await session.endSession(); }
    res.json({ success: true, data: await Order.findById(order.id).lean() });
  } catch (error) { next(error); }
});

router.get('/returns', requirePermission('returns.view'), async (req, res, next) => {
  try { res.json({ success: true, data: await ReturnRequest.find(req.query.status ? { status: req.query.status } : {}).populate('order', 'orderNo total paymentMethod').populate('customer', 'name email').sort({ createdAt: -1 }).lean() }); }
  catch (error) { next(error); }
});
router.patch('/returns/:id/status', requirePermission('returns.update'), async (req, res, next) => {
  try {
    const record = await ReturnRequest.findById(req.params.id);
    if (!record) return res.status(404).json({ success: false, message: 'Return request not found' });
    const nextStatus = String(req.body.status || '');
    const transitions = { requested: ['approved','rejected'], approved: ['received'], received: ['refund_processing'], refund_processing: ['refunded'] };
    if (!transitions[record.status]?.includes(nextStatus)) return res.status(409).json({ success: false, message: `Cannot move a ${record.status} return to ${nextStatus}` });
    const refundReference = String(req.body.refundReference || '').trim();
    if (nextStatus === 'refunded' && refundReference.length < 3) return res.status(400).json({ success: false, message: 'A confirmed refund reference is required' });
    record.status = nextStatus;
    record.reviewNote = String(req.body.note || '').slice(0, 1000);
    if (nextStatus === 'refunded') record.refundReference = refundReference.slice(0,120);
    record.timeline.push({ status: nextStatus, note: record.reviewNote || `Return updated to ${nextStatus}`, actor: req.user.id });
    await record.save();
    res.json({ success: true, data: record });
  } catch (error) { next(error); }
});

export default router;
