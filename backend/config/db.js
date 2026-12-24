const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('MongoDB connected');
  } catch (error) {
    const code = error.cause?.code || error.code || error.name;
    console.error('MongoDB connection failed', /^[A-Za-z0-9_]+$/.test(code) ? code : 'connection error');
    process.exit(1);
  }
};

module.exports = connectDB;
