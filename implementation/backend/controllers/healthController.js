function getStatus(req, res) {
  res.json({ status: 'ok', service: 'wildlife-information-system-api' });
}

module.exports = { getStatus };
