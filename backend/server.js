if (require.main === module) {
  if (process.argv.includes('--isolated')) throw Error('Restart npm run dev to load backend/.env.');
  const local = process.argv.includes('--development');
  if (local) require('./scripts/development').configure();
  else require('dotenv').config();
  if (!local) require('./config/production').validateProduction();
  // Provisioning is reviewed separately from serving requests.
  const mongoose = require('mongoose');
  mongoose.set('autoCreate', false);
  mongoose.set('autoIndex', false);
  const connectDB = require('./config/db');
  const { APP_CONSTANTS } = require('./utils/constants');
  const app = require('./app');

  connectDB(local).then(() => {
    if (local) require('./services/repair').schedule();
    if (!local && process.env.NODE_ENV === 'development' && process.env.DEV_LOCAL_REPAIR === 'true' && require('./services/pricing').enabled() &&
        /^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(process.env.MONGO_URI)) {
      require('./services/repair').schedule();
    }
    const PORT = process.env.PORT || 5800;
    const server = app.listen(PORT, local ? '127.0.0.1' : undefined, () =>
      console.log(`🚀 Server running on port ${PORT} (${APP_CONSTANTS.NODE_ENV})`)
    );
    for (const signal of ['SIGTERM', 'SIGINT']) {
      process.once(signal, () => {
        server.close(async () => {
          await require('mongoose').disconnect();
          process.exit(0);
        });
        setTimeout(() => process.exit(1), 10000).unref();
      });
    }
  });
}
