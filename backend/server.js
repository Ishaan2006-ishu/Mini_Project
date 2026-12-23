if (require.main === module) {
  require('dotenv').config();
  const connectDB = require('./config/db');
  const { APP_CONSTANTS } = require('./utils/constants');
  const app = require('./app');

  connectDB().then(() => {
    if (process.env.DEV_LOCAL_REPAIR === 'true' && require('./services/pricing').enabled() &&
        /^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(process.env.MONGO_URI)) {
      require('./services/repair').schedule();
    }
  });
  const PORT = process.env.PORT || 5800;
  app.listen(PORT, () =>
    console.log(`🚀 Server running on port ${PORT} (${APP_CONSTANTS.NODE_ENV})`)
  );
}
