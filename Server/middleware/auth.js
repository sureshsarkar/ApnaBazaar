import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export async function requireAuth(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ success: false, message: 'Sign in to continue' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select('name email role status permissions');
    if (!user || user.status !== 'active') return res.status(401).json({ success: false, message: 'Account is unavailable' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Session expired. Please sign in again.' });
  }
}

export function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ success: false, message: 'You do not have permission to do this' });
    next();
  };
}

export function requirePermission(permission) {
  return (req, res, next) => {
    if (req.user?.role === 'super_admin' || req.user?.permissions?.includes(permission)) return next();
    return res.status(403).json({ success: false, message: `Missing permission: ${permission}` });
  };
}
