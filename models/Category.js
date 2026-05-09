const mongoose = require('mongoose');

/**
 * Category model — replaces your `shops` collection (which despite its name
 * actually stores categories like Bakery/Grocery/etc with name + icon).
 *
 * Renamed to 'Category' for clarity. Old data migrates 1-to-1.
 */
const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    icon: String, // emoji or short string
    broadCategory: String, // grouping (e.g. "Food", "Daily Essentials")
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Category', categorySchema);
