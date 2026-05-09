const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Verify JWT and attach user to req.user.
 * Reads token from `Authorization: Bearer <token>` header.
 */
async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;

    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User not found or inactive' });
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired, please login again' });
    }
    return res.status(401).json({ error: 'Invalid token' });
  }
}

/**
 * Restrict route to specific role(s).
 * Usage: requireRole('admin') or requireRole('admin', 'shop_owner')
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Forbidden — requires role: ${allowedRoles.join(' or ')}`,
      });
    }
    next();
  };
}

/**
 * For shop owners: ensure they own the shop they're modifying.
 * Expects req.params.shopId or req.body.shopId.
 * Admins bypass this check.
 */
async function requireShopOwnership(req, res, next) {
  try {
    if (req.user.role === 'admin') return next();

    if (req.user.role !== 'shop_owner') {
      return res.status(403).json({ error: 'Only shop owners can do this' });
    }

    const shopId = req.params.shopId || req.body.shopId;
    if (!shopId) {
      return res.status(400).json({ error: 'shopId required' });
    }

    const owns = req.user.ownedShops.some((id) => id.toString() === shopId.toString());
    if (!owns) {
      return res.status(403).json({ error: "You don't own this shop" });
    }

    next();
  } catch (err) {
    res.status(500).json({ error: 'Authorization check failed' });
  }
}

module.exports = { requireAuth, requireRole, requireShopOwnership };
