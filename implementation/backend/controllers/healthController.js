function getStatus(req, res) {
  res.json({ status: 'ok', service: 'wis-gps-api' });
}

module.exports = { getStatus };
