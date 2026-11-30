import { Router } from 'express';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { allowRoles, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, allowRoles('vendor'));

router.get('/dashboard', async (req, res, next) => {
  try {
    const [products, lowStock, orders] = await Promise.all([
      Product.countDocuments({ vendor: req.user.id }),
      Product.countDocuments({ vendor: req.user.id, status: 'active', stock: { $lte: 5 } }),
      Order.find({ 'vendorOrders.vendor': req.user.id }).select('vendorOrders subtotal createdAt').lean(),
    ]);
    const vendorOrders = orders.flatMap(order => order.vendorOrders.filter(sub => String(sub.vendor) === req.user.id).map(sub => ({ status: sub.status, orderDate: order.createdAt })));
    res.json({ success: true, data: { products, lowStock, orders: vendorOrders.length, pendingOrders: vendorOrders.filter(order => ['confirmed','processing','packed'].includes(order.status)).length } });
  } catch (error) { next(error); }
});

router.get('/products', async (req, res, next) => {
  try { res.json({ success: true, data: await Product.find({ vendor: req.user.id }).populate('category', 'name').sort({ createdAt: -1 }).lean() }); }
  catch (error) { next(error); }
});
router.post('/products', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim(), slug = String(req.body.slug || name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), price = Number(req.body.price);
    if (!name || !slug || !Number.isFinite(price) || price < 0) return res.status(400).json({ success: false, message: 'Product name and a valid price are required' });
    const product = await Product.create({ name, slug, description: String(req.body.description || ''), category: req.body.category || undefined, sku: String(req.body.sku || '').trim() || undefined, price, stock: Math.max(0, Number(req.body.stock) || 0), images: Array.isArray(req.body.images) ? req.body.images.slice(0, 10) : [], status: 'pending', vendor: req.user.id });
    res.status(201).json({ success: true, data: product });
  } catch (error) { if (error.code === 11000) return res.status(409).json({ success: false, message: 'That slug or SKU is already in use' }); next(error); }
});
router.patch('/products/:id', async (req, res, next) => {
  try {
    const updates = {};
    for (const key of ['name','description','category','sku','price','stock','images','attributes','variants']) if (req.body[key] !== undefined) updates[key] = req.body[key];
    if (req.body.slug !== undefined) updates.slug = String(req.body.slug).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const product = await Product.findOneAndUpdate({ _id: req.params.id, vendor: req.user.id }, updates, { new: true, runValidators: true }).populate('category', 'name');
    if (!product) return res.status(404).json({ success: false, message: 'Product not found in your store' });
    res.json({ success: true, data: product });
  } catch (error) { next(error); }
});
router.get('/orders', async (req, res, next) => {
  try {
    const orders = await Order.find({ 'vendorOrders.vendor': req.user.id }).populate('customer', 'name').sort({ createdAt: -1 }).lean();
    const data = orders.map(order => ({ ...order, items: order.items.filter(item => String(item.vendor) === req.user.id), vendorOrder: order.vendorOrders.find(sub => String(sub.vendor) === req.user.id) }));
    res.json({ success: true, data });
  } catch (error) { next(error); }
});
router.patch('/orders/:id/status', async (req, res, next) => {
  try {
    const status = String(req.body.status || '');
    if (!['processing','packed','shipped','out_for_delivery','delivered'].includes(status)) return res.status(400).json({ success: false, message: 'Invalid order status' });
    const order = await Order.findOneAndUpdate({ _id: req.params.id, vendorOrders: { $elemMatch: { vendor: req.user.id } } }, { $set: { 'vendorOrders.$.status': status }, $push: { timeline: { status, note: `Vendor updated fulfillment to ${status}`, actor: req.user.id } } }, { new: true });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found for your store' });
    res.json({ success: true, data: order });
  } catch (error) { next(error); }
});
export default router;
