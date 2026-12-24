const mongoose = require('mongoose');

const connectDB = async (development = false) => {
  try {
    const local = require('./local');
    if (development && !local.manualFeatures()) throw Error('Development configuration rejected');
    await mongoose.connect(process.env.MONGO_URI, development ? { dbName: local.database } : {});
    if (development) await local.provision(mongoose.connection.db);
    console.log(development ? 'Atlas connected to mockmate_dev' : 'MongoDB connected');
  } catch (error) {
    const code = error.cause?.code || error.code || error.name;
    console.error('MongoDB connection failed', /^[A-Za-z0-9_]+$/.test(code) ? code : 'connection error');
    process.exit(1);
  }
};

module.exports = connectDB;
