import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (name.length < 2 || name.length > 120) return res.status(400).json({ success: false, message: 'Enter a name between 2 and 120 characters' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    if (password.length < 10 || password.length > 128) return res.status(400).json({ success: false, message: 'Password must be at least 10 characters' });
    if (await User.exists({ email })) return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12), role: 'customer' });
    res.status(201).json({ success: true, data: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) { next(error); }
});

router.post('/vendor-application', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim(), email = String(req.body.email || '').trim().toLowerCase(), password = String(req.body.password || ''), storeName = String(req.body.storeName || '').trim(), phone = String(req.body.phone || '').trim();
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10 || storeName.length < 2 || phone.length < 7) return res.status(400).json({ success: false, message: 'Provide your name, valid email, password, store name, and phone number' });
    if (await User.exists({ email })) return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12), role: 'vendor', status: 'pending_review', vendorProfile: { storeName, phone, description: String(req.body.description || '').slice(0, 1500) } });
    res.status(201).json({ success: true, message: 'Vendor application submitted for review', data: { id: user.id, name: user.name, email: user.email, status: user.status } });
  } catch (error) { next(error); }
});

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || user.status !== 'active' || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ success: false, message: 'Email or password is incorrect' });
    }
    const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '8h', issuer: 'apnabazaar' });
    res.json({ success: true, data: { token, user: { id: user.id, name: user.name, email: user.email, role: user.role, permissions: user.permissions } } });
  } catch (error) { next(error); }
});

router.get('/me', requireAuth, (req, res) => res.json({ success: true, data: req.user }));
export default router;
