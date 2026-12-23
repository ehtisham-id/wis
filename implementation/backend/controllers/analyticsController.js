const analyticsService = require('../services/analyticsService');

function getAnalytics(req, res) {
  res.json(analyticsService.getAnalytics());
}

module.exports = { getAnalytics };
