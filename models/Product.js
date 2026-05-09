const mongoose = require('mongoose');

/**
 * Product model — replaces `products` collection.
 * Mirrors fields from your existing admin/manage-products.html save logic.
 *
 * Note: shopName is kept as a String (not ObjectId) to mirror your existing
 * data. We ALSO store a shop ObjectId reference for proper relations and
 * cascading. Both stay in sync.
 */
const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, index: true },

    // Shop reference — both kept for migration compatibility
    shopName: { type: String, required: true, index: true },
    shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', index: true },

    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, default: null, min: 0 },

    // Your existing format: free-text weight string like "500g", "1kg", "200ml"
    weight: { type: String, default: null, trim: true },

    stock: { type: Number, default: null, min: 0 },
    category: { type: String, default: null, index: true },
    description: { type: String, default: null, maxlength: 1000 },

    // Images on Cloudinary
    image: { type: String, default: null }, // primary image URL (legacy single-field)
    images: { type: [String], default: [] }, // multi-image array

    // Cloudinary public IDs (so we can delete from Cloudinary later)
    imagePublicIds: { type: [String], default: [] },

    // Computed/helper fields
    discount: { type: Number, default: 0, min: 0, max: 100 }, // %
    inStock: { type: Boolean, default: true, index: true },
    isActive: { type: Boolean, default: true, index: true },

    tags: [{ type: String, lowercase: true, trim: true }],
  },
  { timestamps: true }
);

// Text search across name, category, description
productSchema.index({ name: 'text', category: 'text', description: 'text' });

// Auto-compute discount % and inStock flag
productSchema.pre('save', function (next) {
  if (this.mrp && this.mrp > this.price) {
    this.discount = Math.round(((this.mrp - this.price) / this.mrp) * 100);
  } else {
    this.discount = 0;
  }
  this.inStock = this.stock == null ? true : this.stock > 0;
  next();
});

module.exports = mongoose.model('Product', productSchema);
