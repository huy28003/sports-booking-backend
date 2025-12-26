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

// GET /api/sports - Lấy danh sách môn thể thao (Công khai)
router.get('/', getAllSports);

// POST /api/sports - Tạo môn thể thao mới (Chỉ Admin)
router.post('/', authMiddleware, adminMiddleware, createSport);

// PUT /api/sports/:id - Cập nhật môn thể thao (Chỉ Admin)
router.put('/:id', authMiddleware, adminMiddleware, updateSport);

// DELETE /api/sports/:id - Xóa môn thể thao (Chỉ Admin)
router.delete('/:id', authMiddleware, adminMiddleware, deleteSport);

module.exports = router;
