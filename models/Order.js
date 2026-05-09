const mongoose = require('mongoose');

/**
 * Order model — handles both `orders` (bike) and `transport-orders` (vehicle).
 * Distinguished by `orderType`. Mirrors your checkout.html structure.
 */
const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    name: String,
    price: Number,
    qty: Number,
    weight: String,
    image: String,
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderType: {
      type: String,
      enum: ['bike', 'transport'],
      required: true,
      index: true,
    },

    // Customer
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    customerName: String,
    customerEmail: String,
    customerPhone: String,
    address: String,
    addressLat: Number,
    addressLng: Number,

    // Shop
    shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', index: true },
    shopName: { type: String, index: true },

    // Items
    items: [orderItemSchema],

    // Vehicle (for transport orders)
    vehicleId: String,
    vehicleName: String,
    vehicleIcon: String,
    vehiclePerKmRate: Number,

    // Pricing breakdown
    total: Number, // items subtotal
    deliveryFee: Number,
    handlingFee: Number,
    platformFee: Number,
    platformFeePercent: Number,

    // Discount
    discountAmount: { type: Number, default: 0 },
    discountLabel: String,
    discountSource: String,
    discountType: String,
    discountValue: Number,

    grandTotal: Number,
    shopEarning: Number,
    deliveryEarning: Number,

    // Transport-specific (pickup + drop)
    pickupAddress: String,
    pickupLat: Number,
    pickupLng: Number,
    pickupContactName: String,
    pickupContactPhone: String,
    dropAddress: String,
    dropLat: Number,
    dropLng: Number,
    dropContactName: String,
    dropContactPhone: String,
    estimatedFare: Number,
    goodsType: String,
    fromShopOrder: Boolean,

    // Status tracking
    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Preparing', 'Out for Delivery', 'Delivered', 'Cancelled'],
      default: 'Pending',
      index: true,
    },
    deliveryStatus: {
      type: String,
      enum: ['Waiting', 'Assigned', 'Picked Up', 'Delivered'],
      default: 'Waiting',
    },
    pickupStep: { type: Number, default: 0 },

    deliveryAgent: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryAgent', index: true },

    // Payment
    paymentMethod: { type: String, enum: ['cod', 'online'], default: 'cod' },
    paymentStatus: { type: String, enum: ['pending', 'paid', 'failed'], default: 'pending' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
