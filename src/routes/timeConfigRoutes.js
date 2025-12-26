const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const ownerMiddleware = require('../middlewares/ownerMiddleware');
const {
  getTimeConfigs,
  getTimeConfigById,
  createTimeConfig,
  updateTimeConfig,
  deleteTimeConfig
} = require('../controllers/timeConfigController');

// Public routes (Guest can view time configs)
router.get('/courtgroups/:courtGroupId/timeconfigs', getTimeConfigs);
router.get('/timeconfigs/:id', getTimeConfigById);

// Owner routes (protected)
router.use(authMiddleware);
router.use(ownerMiddleware);

router.post('/courtgroups/:courtGroupId/timeconfigs', createTimeConfig);
router.put('/timeconfigs/:id', updateTimeConfig);
router.delete('/timeconfigs/:id', deleteTimeConfig);

module.exports = router;
