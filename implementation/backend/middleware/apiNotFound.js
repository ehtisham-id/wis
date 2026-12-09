module.exports = function apiNotFound(req, res) {
  res.status(404).json({ error: 'API endpoint not found' });
};
