var express = require('express');
var router = express.Router();
const gpsDeviceModel = require('../models/gpsDeviceModel');

function getInitialState() {
  return {
    devices: gpsDeviceModel.findAll().map(gpsDeviceModel.toApiDevice),
  };
}

router.get('/', function(req, res) {
  const initialState = getInitialState();
  const initialStateJson = JSON.stringify(initialState)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  res.render('index', { initialState, initialStateJson });
});

module.exports = router;
