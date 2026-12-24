const port = 27185;
const replica = 'mockmateDev';
const address = '127.0.0.1:' + port;
const uri = 'mongodb://' + address + '/mockmate_development?replicaSet=' + replica + '&directConnection=true';

// Allow development-only tools against Atlas only with an explicit owner opt-in.
function manualFeatures() {
  if (process.env.MONGO_URI === uri) return true;
  if (process.env.NODE_ENV !== 'development' || process.env.DEV_ATLAS_MANUAL !== 'true' ||
      !process.argv.includes('--development')) return false;
  try {
    const target = new URL(process.env.MONGO_URI);
    return target.protocol === 'mongodb+srv:' && target.hostname.toLowerCase().endsWith('.mongodb.net');
  } catch { return false; }
}
module.exports = { uri, manualFeatures };
