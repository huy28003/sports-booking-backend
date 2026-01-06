const express = require('express');
const router = express.Router();
const { 
  getAllSports, 
  createSport, 
  updateSport, 
  deleteSport 
} = require('../controllers/sportController');
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');

// Lấy danh sách tất cả môn thể thao
router.get('/', getAllSports);
// Tạo môn thể thao mới (Chỉ Admin)
router.post('/', authMiddleware, adminMiddleware, createSport);
// Cập nhật thông tin môn thể thao (Chỉ Admin)
router.put('/:id', authMiddleware, adminMiddleware, updateSport);
// Xóa môn thể thao khỏi hệ thống (Chỉ Admin)
router.delete('/:id', authMiddleware, adminMiddleware, deleteSport);

module.exports = router;
