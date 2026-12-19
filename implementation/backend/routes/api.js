const express = require('express');
const healthController = require('../controllers/healthController');
const gpsController = require('../controllers/gpsController');
const apiNotFound = require('../middleware/apiNotFound');
const asyncHandler = require('../middleware/asyncHandler');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

router.use((req, res, next) => {
  req.body = req.body || {};
  next();
});

router.get('/health', asyncHandler(healthController.getStatus));
router.post('/gps/location', asyncHandler(gpsController.receiveTelemetry));
router.use(requireAdmin);
router.get('/gps/devices', asyncHandler(gpsController.listDevices));
router.get('/gps/locations', asyncHandler(gpsController.listDevices));
router.put('/gps/devices/:deviceId/assign', asyncHandler(gpsController.assignAnimal));
router.get('/gps/devices/:deviceId/history', asyncHandler(gpsController.getHistory));
router.use(apiNotFound);

module.exports = router;
