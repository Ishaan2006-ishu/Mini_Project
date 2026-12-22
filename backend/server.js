if (require.main === module) {
  require('dotenv').config();
  const connectDB = require('./config/db');
  const { APP_CONSTANTS } = require('./utils/constants');
  const app = require('./app');

  connectDB();
  const PORT = process.env.PORT || 5800;
  app.listen(PORT, () =>
    console.log(`🚀 Server running on port ${PORT} (${APP_CONSTANTS.NODE_ENV})`)
  );
}
