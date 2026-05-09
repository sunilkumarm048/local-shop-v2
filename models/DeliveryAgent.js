const mongoose = require('mongoose');

/**
 * DeliveryAgent model — replaces `delivery` collection.
 * Mirrors fields from your delivery/register.html.
 */
const deliveryAgentSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },

    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    phone: { type: String, required: true, trim: true },

    licenseNumber: { type: String, required: true, trim: true },
    bikeNumber: { type: String, required: true, trim: true },
    vehicleType: {
      type: String,
      enum: ['bike', 'scooter', 'auto', 'mini_truck', 'truck'],
      default: 'bike',
    },

    // Live location
    lat: Number,
    lng: Number,
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [0, 0] },
    },

    available: { type: Boolean, default: true, index: true },
    verified: { type: Boolean, default: false, index: true },

    // Stats
    earnings: { type: Number, default: 0 },
    totalDeliveries: { type: Number, default: 0 },

    // Wallet
    walletBalance: { type: Number, default: 0 },
  },
  { timestamps: true }
);

deliveryAgentSchema.index({ location: '2dsphere' });

deliveryAgentSchema.pre('save', function (next) {
  if (this.lat != null && this.lng != null) {
    this.location = { type: 'Point', coordinates: [this.lng, this.lat] };
  }
  next();
});

module.exports = mongoose.model('DeliveryAgent', deliveryAgentSchema);
