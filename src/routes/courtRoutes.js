const express = require('express');
const router = express.Router();
const { getCourtsByGroupId, getAvailableTimeSlots,
    getNearbyCourtGroups, searchCourtGroups, getCourtGroupById } = require('../controllers/courtController');

// Tìm kiếm cụm sân gần đây (dựa trên vị trí)
router.get('/nearby', getNearbyCourtGroups);

// Tìm kiếm cụm sân (theo tên, địa chỉ...)
router.get('/search', searchCourtGroups);

// Lọc cụm sân theo tiêu chí
router.get('/filter', searchCourtGroups);

// Lấy thông tin chi tiết của một cụm sân
router.get('/:groupId', getCourtGroupById);

// Lấy các khung giờ còn trống của một sân con cụ thể
router.get('/:courtId/available-time-slots', getAvailableTimeSlots);

// Lấy danh sách sân con thuộc một cụm sân
router.get('/', getCourtsByGroupId);


module.exports = router;
