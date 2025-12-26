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

// ============= DASHBOARD & STATISTICS =============
// GET /api/admin/stats
router.get('/stats', getDashboardStats);

// GET /api/admin/revenue-stats
router.get('/revenue-stats', getRevenueStats);

// ============= USER MANAGEMENT =============
// GET /api/admin/users
router.get('/users', getAllUsers);

// PUT /api/admin/users/:userId/role
router.put('/users/:userId/role', updateUserRole);

// DELETE /api/admin/users/:userId
router.delete('/users/:userId', deleteUser);

// POST /api/admin/users - Tạo người dùng mới
router.post('/users', createUser);

// ============= BOOKING MANAGEMENT =============
// GET /api/admin/bookings
router.get('/bookings', getAllBookings);

// GET /api/admin/bookings/:bookingId
router.get('/bookings/:bookingId', getBookingById);

// PUT /api/admin/bookings/:bookingId/status
router.put('/bookings/:bookingId/status', updateBookingStatus);

// POST /api/admin/bookings - Tạo mới
router.post('/bookings', createBooking);

// PUT /api/admin/bookings/:bookingId - Cập nhật
router.put('/bookings/:bookingId', updateBooking);

// DELETE /api/admin/bookings/:bookingId - Xóa cứng
router.delete('/bookings/:bookingId/hard', deleteBooking);

// DELETE /api/admin/bookings/:bookingId - Hủy (Soft)
router.delete('/bookings/:bookingId', cancelBooking);

// ============= COURT MANAGEMENT =============
// GET /api/admin/courts
router.get('/courts', getAllCourtGroups);

// GET /api/admin/courts/:courtId
router.get('/courts/:courtId', getCourtGroupById);

// GET /api/admin/sub-courts/:groupId
router.get('/sub-courts/:groupId', getSubCourtsByGroupId);

// PUT /api/admin/courts/:courtId/status
router.put('/courts/:courtId/status', updateCourtStatus);

// DELETE /api/admin/courts/:courtId
router.delete('/courts/:courtId', deleteCourtGroup);

module.exports = router;
