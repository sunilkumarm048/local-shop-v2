const mongoose = require('mongoose');

/**
 * Shop model — replaces `localshop-details` collection.
 * Field names mirror your existing Firestore docs so frontend changes are minimal.
 */
const shopSchema = new mongoose.Schema(
  {
    shopName: { type: String, required: true, unique: true, trim: true, index: true },
    category: { type: String, required: true, index: true }, // e.g. "Bakery", "Grocery"
    broadCategory: { type: String, index: true }, // grouping category

    icon: String, // emoji or short string
    email: { type: String, required: true, lowercase: true, trim: true, index: true },

    // Owner reference — replaces Firebase ownerUid
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    // Location
    locality: String,
    address: String,
    lat: Number,
    lng: Number,
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [0, 0] }, // [lng, lat]
    },

    // Status
    verified: { type: Boolean, default: false, index: true },
    isOpen: { type: Boolean, default: true, index: true },

    // Shop-level discount (matches your existing structure)
    discount: {
      enabled: { type: Boolean, default: false },
      type: { type: String, enum: ['percent', 'flat'], default: 'percent' },
      value: { type: Number, default: 0 },
      label: { type: String, default: '' },
    },

    logo: { url: String, publicId: String },
    coverImage: { url: String, publicId: String },
    phone: String,
    rating: { type: Number, default: 0, min: 0, max: 5 },
    totalReviews: { type: Number, default: 0 },
  },
  { timestamps: true }
);

shopSchema.index({ location: '2dsphere' });

// Auto-sync lat/lng → GeoJSON location for "near me" queries
shopSchema.pre('save', function (next) {
  if (this.lat != null && this.lng != null) {
    this.location = { type: 'Point', coordinates: [this.lng, this.lat] };
  }
  next();
});

module.exports = mongoose.model('Shop', shopSchema);
