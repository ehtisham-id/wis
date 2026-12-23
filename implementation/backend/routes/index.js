var express = require('express');
var router = express.Router();
const gpsDeviceModel = require('../models/gpsDeviceModel');
const animalModel = require('../models/animalModel');
const { species } = require('../constants/animalOptions');

function getInitialState() {
  return {
    devices: gpsDeviceModel.findAll().map(gpsDeviceModel.toApiDevice),
    animals: animalModel.findAll(),
  };
}

router.get('/', function(req, res) {
  const initialState = getInitialState();
  const initialStateJson = JSON.stringify(initialState)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
  res.render('index', { initialState, initialStateJson, speciesOptions: species });
});

module.exports = router;
