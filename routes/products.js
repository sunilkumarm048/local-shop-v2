const express = require('express');
const multer = require('multer');
const Product = require('../models/Product');
const Shop = require('../models/Shop');
const { requireAuth, requireRole } = require('../middleware/auth');
const { parseSheet, generateTemplate } = require('../utils/parseSheet');
const { deleteImage, generateSignature } = require('../utils/cloudinary');

const router = express.Router();

// In-memory file upload (CSV/XLSX up to 5 MB)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(csv|xlsx|xls)$/i.test(file.originalname);
    cb(ok ? null : new Error('Only CSV/XLSX files allowed'), ok);
  },
});

/* ─────────────────────────────────────────────────────────────
   PUBLIC ENDPOINTS — for customer browsing (no auth needed)
   ───────────────────────────────────────────────────────────── */

/**
 * GET /api/products
 * Query params: shopName, category, search, page, limit
 * Returns paginated products (so loading 1000s of products is FAST).
 */
router.get('/', async (req, res) => {
  try {
    const {
      shopName,
      category,
      search,
      page = 1,
      limit = 20,
      inStock,
    } = req.query;

    const query = { isActive: true };
    if (shopName) query.shopName = shopName;
    if (category) query.category = category;
    if (inStock === 'true') query.inStock = true;
    if (search) query.$text = { $search: search };

    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
    const skip = (pageNum - 1) * limitNum;

    const [products, total] = await Promise.all([
      Product.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Product.countDocuments(query),
    ]);

    res.json({
      products,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    console.error('List products error:', err);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

/**
 * GET /api/products/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).lean();
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json({ product });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

/* ─────────────────────────────────────────────────────────────
   PROTECTED — shop owners and admins only
   ───────────────────────────────────────────────────────────── */

/**
 * POST /api/products
 * Create a single product. Shop owner can only add to their own shop;
 * admin can add to any shop.
 */
router.post('/', requireAuth, requireRole('shop_owner', 'admin'), async (req, res) => {
  try {
    const { shopName } = req.body;
    if (!shopName) return res.status(400).json({ error: 'shopName required' });

    const shop = await Shop.findOne({ shopName });
    if (!shop) return res.status(404).json({ error: 'Shop not found' });

    // Ownership check (admins bypass)
    if (req.user.role !== 'admin' && shop.owner.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "You don't own this shop" });
    }

    const product = await Product.create({ ...req.body, shop: shop._id });
    res.status(201).json({ product });
  } catch (err) {
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

/**
 * PATCH /api/products/:id
 */
router.patch('/:id', requireAuth, requireRole('shop_owner', 'admin'), async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    // Ownership check
    if (req.user.role !== 'admin') {
      const shop = await Shop.findById(product.shop);
      if (!shop || shop.owner.toString() !== req.user._id.toString()) {
        return res.status(403).json({ error: "You don't own this product's shop" });
      }
    }

    Object.assign(product, req.body);
    await product.save();
    res.json({ product });
  } catch (err) {
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Failed to update product' });
  }
});

/**
 * DELETE /api/products/:id
 * Also deletes images from Cloudinary.
 */
router.delete('/:id', requireAuth, requireRole('shop_owner', 'admin'), async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    if (req.user.role !== 'admin') {
      const shop = await Shop.findById(product.shop);
      if (!shop || shop.owner.toString() !== req.user._id.toString()) {
        return res.status(403).json({ error: "You don't own this product's shop" });
      }
    }

    // Clean up Cloudinary images
    for (const publicId of product.imagePublicIds) {
      await deleteImage(publicId);
    }

    await product.deleteOne();
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

/* ─────────────────────────────────────────────────────────────
   BULK UPLOAD — the main feature you asked for
   ───────────────────────────────────────────────────────────── */

/**
 * GET /api/products/bulk/template
 * Download an XLSX template with sample row + headers.
 */
router.get('/bulk/template', requireAuth, requireRole('shop_owner', 'admin'), (req, res) => {
  const buffer = generateTemplate();
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', 'attachment; filename="products-template.xlsx"');
  res.send(buffer);
});

/**
 * POST /api/products/bulk
 * multipart/form-data: file=<csv|xlsx>, shopName=<optional>
 *
 * - Shop owner: can only upload to shops they own (must specify shopName,
 *   or all rows must reference shops they own)
 * - Admin: can upload to any shop
 *
 * Returns: { inserted, failed, errors[] }
 */
router.post(
  '/bulk',
  requireAuth,
  requireRole('shop_owner', 'admin'),
  upload.single('file'),
  async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

      const { products, errors } = parseSheet(req.file.buffer);

      if (products.length === 0) {
        return res.status(400).json({
          error: 'No valid rows in file',
          errors,
        });
      }

      // For shop owners, restrict to their owned shops
      let allowedShopNames = null;
      if (req.user.role === 'shop_owner') {
        const ownedShops = await Shop.find({ _id: { $in: req.user.ownedShops } }).select('shopName');
        allowedShopNames = new Set(ownedShops.map((s) => s.shopName));
      }

      // Resolve shopName → shop._id for each row
      const shopMap = new Map();
      const uniqueShopNames = [...new Set(products.map((p) => p.shopName))];
      const shops = await Shop.find({ shopName: { $in: uniqueShopNames } });
      shops.forEach((s) => shopMap.set(s.shopName, s._id));

      const validProducts = [];
      const skipErrors = [...errors];

      products.forEach((p, idx) => {
        if (allowedShopNames && !allowedShopNames.has(p.shopName)) {
          skipErrors.push({
            row: idx + 2,
            error: `You don't own shop "${p.shopName}"`,
          });
          return;
        }
        const shopId = shopMap.get(p.shopName);
        if (!shopId) {
          skipErrors.push({
            row: idx + 2,
            error: `Shop "${p.shopName}" not found`,
          });
          return;
        }
        validProducts.push({ ...p, shop: shopId });
      });

      // Bulk insert — much faster than one-by-one
      let inserted = 0;
      if (validProducts.length > 0) {
        // ordered:false so one bad row doesn't stop the rest
        const result = await Product.insertMany(validProducts, { ordered: false });
        inserted = result.length;
      }

      res.json({
        inserted,
        failed: skipErrors.length,
        totalRows: products.length + errors.length,
        errors: skipErrors,
      });
    } catch (err) {
      console.error('Bulk upload error:', err);
      res.status(500).json({ error: 'Bulk upload failed: ' + err.message });
    }
  }
);

/**
 * GET /api/products/upload/signature
 * Returns a signed Cloudinary upload signature for the frontend.
 * Frontend uses this to upload images directly to Cloudinary
 * without exposing the api_secret.
 */
router.get(
  '/upload/signature',
  requireAuth,
  requireRole('shop_owner', 'admin'),
  (req, res) => {
    const sig = generateSignature({ folder: 'local-shop/products' });
    res.json(sig);
  }
);

module.exports = router;
