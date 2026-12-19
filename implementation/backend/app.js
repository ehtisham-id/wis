var express = require('express');
var path = require('path');
var cookieParser = require('cookie-parser');

var indexRouter = require('./routes/index');
var apiRouter = require('./routes/api');
var authRouter = require('./routes/auth');
var apiCors = require('./middleware/apiCors');
var errorHandler = require('./middleware/errorHandler');
var requireAdmin = require('./middleware/requireAdmin');
var eventLogger = require('./services/eventLogger');

var app = express();

app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

app.use(eventLogger.requestLogger);
app.use(express.json({ limit: '3mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.get('/favicon.ico', function(req, res) {
  res.type('image/svg+xml').sendFile(path.join(__dirname, 'public', 'images', 'wis-logo.svg'));
});
app.get('/index.html', function(req, res) {
  res.redirect('/');
});
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

app.use('/', authRouter);
app.use('/api', apiCors);
app.use('/api', apiRouter);
app.use('/', requireAdmin, indexRouter);
app.use(errorHandler);

module.exports = app;
