import { Router } from 'express';
import mongoose from 'mongoose';
import Cart from '../models/Cart.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import ReturnRequest from '../models/ReturnRequest.js';
import { allowRoles, requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth, allowRoles('customer'));

router.get('/cart', async (req, res, next) => {
  try {
    const cart = await Cart.findOne({ customer: req.user.id }).populate('items.product', 'name slug price stock images status').lean();
    res.json({ success: true, data: cart || { items: [] } });
  } catch (error) { next(error); }
});

router.put('/cart/items', async (req, res, next) => {
  try {
    const productId = String(req.body.productId || ''), quantity = Number(req.body.quantity);
    if (!mongoose.isValidObjectId(productId) || !Number.isInteger(quantity) || quantity < 0 || quantity > 99) return res.status(400).json({ success: false, message: 'Choose a valid product and quantity from 0 to 99' });
    if (quantity > 0) {
      const product = await Product.findOne({ _id: productId, status: 'active' }).select('stock name');
      if (!product) return res.status(404).json({ success: false, message: 'Product is unavailable' });
      if (quantity > product.stock) return res.status(409).json({ success: false, message: `Only ${product.stock} in stock` });
    }
    const cart = await Cart.findOneAndUpdate({ customer: req.user.id }, { $setOnInsert: { customer: req.user.id } }, { upsert: true, new: true });
    if (quantity === 0) cart.items = cart.items.filter(item => item.product.toString() !== productId);
    else {
      const existing = cart.items.find(item => item.product.toString() === productId);
      if (existing) existing.quantity = quantity;
      else cart.items.push({ product: productId, quantity });
    }
    await cart.save();
    const populated = await Cart.findById(cart.id).populate('items.product', 'name slug price stock images status').lean();
    res.json({ success: true, data: populated });
  } catch (error) { next(error); }
});

router.post('/orders/checkout', async (req, res, next) => {
  const { address } = req.body;
  const required = ['name', 'phone', 'line1', 'city', 'state', 'postalCode'];
  if (!address || required.some(key => !String(address[key] || '').trim())) return res.status(400).json({ success: false, message: 'Complete the delivery address before placing your order' });
  const idempotencyKey = String(req.get('idempotency-key') || '').slice(0, 100);
  if (!idempotencyKey) return res.status(400).json({ success: false, message: 'An idempotency key is required' });
  const existingOrder = await Order.findOne({ customer: req.user.id, idempotencyKey }).lean();
  if (existingOrder) return res.status(200).json({ success: true, data: existingOrder });
  const session = await mongoose.startSession();
  let placedOrder;
  try {
    await session.withTransaction(async () => {
      const cart = await Cart.findOne({ customer: req.user.id }).session(session);
      if (!cart?.items.length) { const error = new Error('Your cart is empty'); error.status = 400; throw error; }
      const items = [];
      for (const entry of cart.items) {
        const product = await Product.findOneAndUpdate({ _id: entry.product, status: 'active', stock: { $gte: entry.quantity } }, { $inc: { stock: -entry.quantity } }, { new: true, session });
        if (!product) { const error = new Error('A product is out of stock or no longer available'); error.status = 409; throw error; }
        items.push({ _id: new mongoose.Types.ObjectId(), product: product.id, vendor: product.vendor || null, name: product.name, sku: product.sku || '', quantity: entry.quantity, unitPrice: product.price, lineTotal: product.price * entry.quantity });
      }
      const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
      const groups = new Map();
      for (const item of items) { const key = item.vendor?.toString() || 'marketplace'; if (!groups.has(key)) groups.set(key, { vendor: item.vendor, status: 'confirmed', itemIds: [] }); groups.get(key).itemIds.push(item._id); }
      const [order] = await Order.create([{ orderNo: `AB-${Date.now().toString(36).toUpperCase()}`, customer: req.user.id, idempotencyKey, items, vendorOrders: [...groups.values()], address: { ...address, country: address.country || 'India' }, subtotal, shipping: 0, total: subtotal, paymentMethod: 'cod', status: 'confirmed', timeline: [{ status: 'confirmed', note: 'Order placed with cash on delivery', actor: req.user.id }] }], { session });
      cart.items = [];
      await cart.save({ session });
      placedOrder = order;
    });
    res.status(201).json({ success: true, data: placedOrder });
  } catch (error) {
    if (error.code === 11000 && idempotencyKey) {
      const order = await Order.findOne({ customer: req.user.id, idempotencyKey }).lean();
      if (order) return res.status(200).json({ success: true, data: order });
    }
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    next(error);
  } finally { await session.endSession(); }
});

router.get('/orders', async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1), limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const [items, total] = await Promise.all([Order.find({ customer: req.user.id }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(), Order.countDocuments({ customer: req.user.id })]);
    res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

router.post('/orders/:id/cancel', async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const order = await Order.findOne({ _id: req.params.id, customer: req.user.id }).session(session);
      if (!order) { const error = new Error('Order not found'); error.status = 404; throw error; }
      if (order.status !== 'confirmed') { const error = new Error('Only newly confirmed orders can be cancelled'); error.status = 409; throw error; }
      for (const item of order.items) await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
      order.status = 'cancelled';
      order.timeline.push({ status: 'cancelled', note: 'Cancelled by customer', actor: req.user.id });
      await order.save({ session });
      result = order;
    });
    res.json({ success: true, data: result });
  } catch (error) { if (error.status) return res.status(error.status).json({ success: false, message: error.message }); next(error); }
  finally { await session.endSession(); }
});

router.get('/returns', async (req, res, next) => {
  try { res.json({ success: true, data: await ReturnRequest.find({ customer: req.user.id }).populate('order', 'orderNo status').sort({ createdAt: -1 }).lean() }); }
  catch (error) { next(error); }
});
router.post('/returns', async (req, res, next) => {
  try {
    const { orderId, reason, details } = req.body;
    const order = await Order.findOne({ _id: orderId, customer: req.user.id });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (order.status !== 'delivered') return res.status(409).json({ success: false, message: 'Only delivered orders can be returned' });
    const deliveredAt = order.timeline.filter(event => event.status === 'delivered').at(-1)?.at || order.updatedAt;
    if (Date.now() - new Date(deliveredAt).getTime() > 7 * 24 * 60 * 60 * 1000) return res.status(409).json({ success: false, message: 'The 7-day return window has closed' });
    if (!['damaged','wrong_item','missing_item','quality_issue','other'].includes(reason)) return res.status(400).json({ success: false, message: 'Select a return reason' });
    const requested = Array.isArray(req.body.items) ? req.body.items : [];
    if (!requested.length) return res.status(400).json({ success: false, message: 'Select at least one item to return' });
    const items = [];
    for (const item of requested) {
      const source = order.items.id(item.orderItemId);
      const quantity = Number(item.quantity);
      if (!source || !Number.isInteger(quantity) || quantity < 1 || quantity > source.quantity) return res.status(400).json({ success: false, message: 'Return item or quantity is invalid' });
      items.push({ orderItem: source.id, product: source.product, name: source.name, quantity });
    }
    const request = await ReturnRequest.create({ order: order.id, customer: req.user.id, items, reason, details: String(details || '').slice(0, 1500), timeline: [{ status: 'requested', note: 'Return requested by customer', actor: req.user.id }] });
    res.status(201).json({ success: true, data: request });
  } catch (error) { if (error.code === 11000) return res.status(409).json({ success: false, message: 'A return request already exists for this order' }); next(error); }
});

export default router;
