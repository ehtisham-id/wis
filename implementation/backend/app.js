var express = require('express');
var path = require('path');
var cookieParser = require('cookie-parser');
var logger = require('morgan');

var indexRouter = require('./routes/index');
var usersRouter = require('./routes/users');
var apiRouter = require('./routes/api');
var apiCors = require('./middleware/apiCors');
var errorHandler = require('./middleware/errorHandler');

var app = express();

app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.get('/index.html', function(req, res) {
  res.redirect('/');
});
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

app.use('/api', apiCors);
app.use('/api', apiRouter);
app.use('/', indexRouter);
app.use('/users', usersRouter);
app.use(errorHandler);

module.exports = app;
