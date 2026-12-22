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
router.get('/gps/animals', asyncHandler(gpsController.listAnimals));
router.put('/gps/animals/:animalId', asyncHandler(gpsController.updateAnimal));
router.delete('/gps/animals/:animalId', asyncHandler(gpsController.deleteAnimal));
router.delete('/gps/devices/:deviceId', asyncHandler(gpsController.deleteDevice));
router.get('/gps/devices', asyncHandler(gpsController.listDevices));
router.get('/gps/locations', asyncHandler(gpsController.listDevices));
router.put('/gps/devices/:deviceId/assign', asyncHandler(gpsController.assignAnimal));
router.get('/gps/devices/:deviceId/history', asyncHandler(gpsController.getHistory));
router.get('/gps/statistics', asyncHandler(gpsController.getStatistics));
router.get('/gps/geofences', asyncHandler(gpsController.listGeofences));
router.put('/gps/geofences/:geofenceId', asyncHandler(gpsController.upsertGeofence));
router.delete('/gps/geofences/:geofenceId', asyncHandler(gpsController.deleteGeofence));
router.use(apiNotFound);

module.exports = router;
