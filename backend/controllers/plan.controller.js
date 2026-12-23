const { endpoint } = require('./payment.controller');
const pricing = require('../services/pricing');

exports.getPlans = endpoint(() => ({ plans: pricing.catalogue() }));
