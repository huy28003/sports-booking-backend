const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const adminMiddleware = require('../middlewares/adminMiddleware');
const {
  getDashboardStats,
  getRevenueStats,
  getAllUsers,
  updateUserRole,
  deleteUser,
  createUser,
  getAllBookings,
  getBookingById,
  updateBookingStatus,
  cancelBooking,
  getAllCourtGroups,
  getCourtGroupById,
  getSubCourtsByGroupId,
  updateCourtStatus,
  deleteCourtGroup,
  createBooking,
  updateBooking,
  deleteBooking
} = require('../controllers/adminController');

// Tất cả routes đều cần authentication và admin privilege
router.use(authMiddleware);
router.use(adminMiddleware);

// Quản lý Dashboard & Thống kê
// Lấy thống kê tổng quan dashboard
router.get('/stats', getDashboardStats);

// Lấy thống kê doanh thu
router.get('/revenue-stats', getRevenueStats);

// Quản lý Người dùng
// Lấy danh sách tất cả người dùng
router.get('/users', getAllUsers);

// Cập nhật vai trò (Role) của người dùng
router.put('/users/:userId/role', updateUserRole);

// Xóa người dùng khỏi hệ thống
router.delete('/users/:userId', deleteUser);

// Tạo tài khoản người dùng mới (Admin tạo)
router.post('/users', createUser);

// Quản lý Booking (Quản trị viên)
// Lấy danh sách tất cả các đơn đặt sân
router.get('/bookings', getAllBookings);

// Xem chi tiết một đơn đặt sân
router.get('/bookings/:bookingId', getBookingById);

// Cập nhật trạng thái đơn đặt sân
router.put('/bookings/:bookingId/status', updateBookingStatus);

// Admin tạo mới đơn đặt sân
router.post('/bookings', createBooking);

// Admin cập nhật đơn đặt sân
router.put('/bookings/:bookingId', updateBooking);

// Xóa vĩnh viễn đơn đặt sân khỏi database
router.delete('/bookings/:bookingId/hard', deleteBooking);

// Hủy đơn đặt sân (Soft delete)
router.delete('/bookings/:bookingId', cancelBooking);

// Quản lý Cụm sân & Sân con (Quản trị viên)
// Lấy danh sách tất cả các cụm sân
router.get('/courts', getAllCourtGroups);

// Lấy thông tin chi tiết một cụm sân cụ thể
router.get('/courts/:courtId', getCourtGroupById);

// Lấy danh sách sân con thuộc một cụm sân
router.get('/sub-courts/:groupId', getSubCourtsByGroupId);

// Duyệt/Cập nhật trạng thái cụm sân (Phê duyệt)
router.put('/courts/:courtId/status', updateCourtStatus);

// Xóa cụm sân khỏi hệ thống
router.delete('/courts/:courtId', deleteCourtGroup);

module.exports = router;
