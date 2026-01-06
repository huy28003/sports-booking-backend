const express = require('express');
const router = express.Router();
const { 
  createBooking, 
  getBookingsByUser, 
  updateBooking, 
  cancelBooking,
  cancelSlot,
  getBookingDetails,
  getAvailableTimeSlots
} = require('../controllers/bookingController');

// Tạo booking mới
router.post('/', createBooking); 

// Lấy danh sách booking của một user cụ thể
router.get('/user/:userId', getBookingsByUser);

// Lấy các khung giờ còn trống (cho khách đặt)
router.get('/available-slots', getAvailableTimeSlots);

// Xem chi tiết một booking cụ thể
router.get('/:bookingId/details', getBookingDetails);

// Cập nhật thông tin booking
router.put('/:id', updateBooking);

// Hủy toàn bộ booking
router.patch('/:id/cancel', cancelBooking);

// Hủy một khung giờ đơn lẻ trong booking
router.patch('/:bookingId/details/:detailId/cancel', cancelSlot);

module.exports = router;
