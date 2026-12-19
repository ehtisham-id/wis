const authService = require('../services/authService');

function safeReturnTo(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')
    ? value
    : '/';
}

function showLogin(req, res) {
  res.set('Cache-Control', 'no-store');
  const admin = authService.verifySession(req.cookies?.[authService.cookieName]);
  if (admin) {
    res.redirect('/');
    return;
  }
  res.render('login', { error: null, returnTo: safeReturnTo(req.query.returnTo) });
}

async function login(req, res) {
  const returnTo = safeReturnTo(req.body.returnTo);
  const admin = await authService.authenticate(req.body.email, req.body.password);
  if (!admin) {
    res.status(401).render('login', {
      error: 'Email or password is incorrect.',
      returnTo,
    });
    return;
  }

  res.cookie(authService.cookieName, authService.createSessionToken(admin), authService.cookieOptions());
  res.redirect(returnTo);
}

function logout(req, res) {
  const clearOptions = { ...authService.cookieOptions() };
  delete clearOptions.maxAge;
  res.clearCookie(authService.cookieName, clearOptions);
  res.redirect('/login');
}

module.exports = { login, logout, showLogin };
