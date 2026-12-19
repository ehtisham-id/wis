const authService = require('../services/authService');

module.exports = function requireAdmin(req, res, next) {
  const admin = authService.verifySession(req.cookies?.[authService.cookieName]);
  if (admin) {
    res.set('Cache-Control', 'no-store');
    req.admin = admin;
    next();
    return;
  }

  if (req.originalUrl.startsWith('/api/')) {
    res.status(401).json({ error: 'Admin login required' });
    return;
  }
  res.redirect(`/login?returnTo=${encodeURIComponent(req.originalUrl)}`);
};
