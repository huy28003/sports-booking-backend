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

// Các tuyến đường công khai (Khách có thể xem cấu hình giờ)
// Lấy danh sách cấu hình giờ của một cụm sân
router.get('/courtgroups/:courtGroupId/timeconfigs', getTimeConfigs);
// Lấy chi tiết một cấu hình giờ theo ID
router.get('/timeconfigs/:id', getTimeConfigById);

// Các tuyến đường dành cho Chủ sân (Yêu cầu đăng nhập & quyền chủ sân)
router.use(authMiddleware);
router.use(ownerMiddleware);

// Tạo cấu hình giờ mới cho cụm sân
router.post('/courtgroups/:courtGroupId/timeconfigs', createTimeConfig);
// Cập nhật cấu hình giờ
router.put('/timeconfigs/:id', updateTimeConfig);
// Xóa cấu hình giờ
router.delete('/timeconfigs/:id', deleteTimeConfig);

module.exports = router;
