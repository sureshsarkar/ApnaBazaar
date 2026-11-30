import { Router } from 'express';
import Category from '../models/Category.js';
import Product from '../models/Product.js';

const router = Router();

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await Category.find({ status: 'active' }).sort({ displayOrder: 1, name: 1 }).lean();
    res.json({ success: true, data: categories });
  } catch (error) { next(error); }
});

router.get('/products', async (req, res, next) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 24));
    const filter = { status: 'active' };
    if (req.query.category) filter.category = req.query.category;
    if (req.query.search) filter.$text = { $search: String(req.query.search).slice(0, 100) };
    if (req.query.minPrice || req.query.maxPrice) {
      filter.price = {};
      if (req.query.minPrice) filter.price.$gte = Math.max(0, Number(req.query.minPrice) || 0);
      if (req.query.maxPrice) filter.price.$lte = Math.max(0, Number(req.query.maxPrice) || 0);
    }
    const [items, total] = await Promise.all([
      Product.find(filter).populate('category', 'name slug').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);
    res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
});

export default router;
