const express = require('express');
const animalController = require('../controllers/animalController');
const alertController = require('../controllers/alertController');
const analyticsController = require('../controllers/analyticsController');
const deviceController = require('../controllers/deviceController');
const healthController = require('../controllers/healthController');
const locationController = require('../controllers/locationController');
const observationController = require('../controllers/observationController');
const simulationController = require('../controllers/simulationController');
const taskController = require('../controllers/taskController');
const userController = require('../controllers/userController');
const zoneController = require('../controllers/zoneController');
const apiNotFound = require('../middleware/apiNotFound');
const asyncHandler = require('../middleware/asyncHandler');

const router = express.Router();

router.use((req, res, next) => {
  req.body = req.body || {};
  next();
});

router.get('/health', asyncHandler(healthController.getStatus));
router.get('/locations', asyncHandler(locationController.getTrackedAnimals));
router.get('/location', asyncHandler(locationController.getLatest));
router.post('/location', asyncHandler(locationController.create));
router.post('/location/:deviceId', asyncHandler(locationController.createForDevice));
router.get('/animals', asyncHandler(animalController.list));
router.post('/animals', asyncHandler(animalController.create));
router.get('/animals/:id/history', asyncHandler(animalController.getHistory));
router.get('/animals/:id', asyncHandler(animalController.getById));
router.get('/observations', asyncHandler(observationController.list));
router.get('/alerts', asyncHandler(alertController.list));
router.post('/incidents', asyncHandler(alertController.create));
router.patch('/incidents/:id', asyncHandler(alertController.resolve));
router.get('/analytics', asyncHandler(analyticsController.getAnalytics));
router.get('/simulation', asyncHandler(simulationController.getStatus));
router.patch('/simulation', asyncHandler(simulationController.updateStatus));
router.get('/tasks', asyncHandler(taskController.list));
router.post('/tasks', asyncHandler(taskController.create));
router.patch('/tasks/:id', asyncHandler(taskController.update));
router.get('/devices', asyncHandler(deviceController.list));
router.post('/devices', asyncHandler(deviceController.create));
router.get('/users', asyncHandler(userController.list));
router.post('/users', asyncHandler(userController.create));
router.get('/zones', asyncHandler(zoneController.list));
router.post('/zones', asyncHandler(zoneController.create));
router.use(apiNotFound);

module.exports = router;
