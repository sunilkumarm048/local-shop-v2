const mongoose = require('mongoose');

async function connectDB() {
  try {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error('MONGODB_URI is not set in .env');

    await mongoose.connect(uri, {
      // Modern Mongoose (v6+) uses these defaults — kept explicit for clarity
      autoIndex: process.env.NODE_ENV !== 'production',
    });

    console.log('✓ MongoDB connected:', mongoose.connection.name);
  } catch (err) {
    console.error('✗ MongoDB connection failed:', err.message);
    process.exit(1);
  }
}

module.exports = connectDB;
