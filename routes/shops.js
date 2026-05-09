const express = require('express');
const Shop = require('../models/Shop');
const User = require('../models/User');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/shops
 * Public listing. Query: category, broadCategory, isOpen, verified, near (lng,lat,radiusKm)
 */
router.get('/', async (req, res) => {
  try {
    const { category, broadCategory, isOpen, verified, near } = req.query;
    const query = {};
    if (category) query.category = category;
    if (broadCategory) query.broadCategory = broadCategory;
    if (isOpen) query.isOpen = isOpen === 'true';
    if (verified) query.verified = verified === 'true';

    if (near) {
      // near format: "lng,lat,radiusKm"  e.g. "85.8245,20.2961,5"
      const [lng, lat, radiusKm = 5] = near.split(',').map(Number);
      query.location = {
        $near: {
          $geometry: { type: 'Point', coordinates: [lng, lat] },
          $maxDistance: radiusKm * 1000,
        },
      };
    }

    const shops = await Shop.find(query).limit(200).lean();
    res.json({ shops });
  } catch (err) {
    console.error('List shops error:', err);
    res.status(500).json({ error: 'Failed to fetch shops' });
  }
});

/**
 * GET /api/shops/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const shop = await Shop.findById(req.params.id).lean();
    if (!shop) return res.status(404).json({ error: 'Shop not found' });
    res.json({ shop });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch shop' });
  }
});

/**
 * POST /api/shops
 * Create a shop (called when shop_owner registers their shop).
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'shop_owner' && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only shop owners or admins can create shops' });
    }

    const existing = await Shop.findOne({ shopName: req.body.shopName });
    if (existing) {
      return res.status(409).json({ error: 'Shop name already taken' });
    }

    const shop = await Shop.create({
      ...req.body,
      owner: req.user._id,
      email: req.body.email || req.user.email,
      verified: false, // admin must verify
    });

    // Link shop to user
    await User.findByIdAndUpdate(req.user._id, { $push: { ownedShops: shop._id } });

    res.status(201).json({ shop });
  } catch (err) {
    console.error('Create shop error:', err);
    res.status(500).json({ error: 'Failed to create shop' });
  }
});

/**
 * PATCH /api/shops/:id
 * Owner can update their shop. Admin can update any shop (including verified flag).
 */
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const shop = await Shop.findById(req.params.id);
    if (!shop) return res.status(404).json({ error: 'Shop not found' });

    const isOwner = shop.owner.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Non-admins cannot change `verified` flag
    if (!isAdmin) delete req.body.verified;
    // Nobody can change owner via this route
    delete req.body.owner;

    Object.assign(shop, req.body);
    await shop.save();
    res.json({ shop });
  } catch (err) {
    console.error('Update shop error:', err);
    res.status(500).json({ error: 'Failed to update shop' });
  }
});

/**
 * PATCH /api/shops/:id/toggle-open
 * Quick toggle for shop owner to open/close shop.
 */
router.patch('/:id/toggle-open', requireAuth, async (req, res) => {
  try {
    const shop = await Shop.findById(req.params.id);
    if (!shop) return res.status(404).json({ error: 'Shop not found' });

    const isOwner = shop.owner.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    shop.isOpen = !shop.isOpen;
    await shop.save();
    res.json({ shop });
  } catch (err) {
    res.status(500).json({ error: 'Failed to toggle shop' });
  }
});

module.exports = router;
