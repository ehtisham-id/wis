var express = require('express');
var router = express.Router();
const animalModel = require('../models/animalModel');
const deviceModel = require('../models/deviceModel');
const incidentModel = require('../models/incidentModel');
const taskModel = require('../models/taskModel');
const userModel = require('../models/userModel');
const zoneModel = require('../models/zoneModel');
const analyticsService = require('../services/analyticsService');
const locationService = require('../services/locationService');
const simulationRuntime = require('../services/simulationRuntime');

function getInitialState() {
  return {
    center: [30.3753, 69.3451],
    animals: animalModel.findAll(),
    zones: zoneModel.findAll().map((zone) => ({
      ...zone,
      center: [zone.center.lat, zone.center.lng],
    })),
    incidents: incidentModel.findAll(),
    tasks: taskModel.findAll(),
    devices: deviceModel.findAll().map((device) => ({
      ...device,
      animal: device.animal || '—',
    })),
    users: userModel.findAll(),
    analytics: analyticsService.getAnalytics(),
    mobileTrackers: locationService.getTrackerProfiles(),
    simulation: simulationRuntime.getStatus(),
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
