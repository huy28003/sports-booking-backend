const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const ownerMiddleware = require('../middlewares/ownerMiddleware');
const upload = require('../middlewares/uploadMiddleware');
const {
  getDashboardStats,
  getMyCourts,
  getCourtGroupById,
  addCourt,
  updateCourt,
  deleteCourt,
  getMyBookings,
  getBookingById,
  updateBookingStatus,
  cancelBooking,
  cancelSlot,
  markSlotAsRefunded,
  markBookingAsRefunded,
  getSubCourts,
  addSubCourt,
  updateSubCourt,
  deleteSubCourt,
  getRevenueStats,
  getRevenueTransactions
} = require('../controllers/ownerController');

// Tất cả routes được bảo vệ bởi auth + owner middleware
router.use(authMiddleware);
router.use(ownerMiddleware);

// Quản lý Dashboard
router.get('/stats', getDashboardStats);

// Quản lý Sân
router.get('/courts', getMyCourts);
router.get('/courts/:id', getCourtGroupById);
router.post('/courts', upload.array('images', 5), addCourt); 
router.put('/courts/:id', updateCourt);
router.delete('/courts/:id', deleteCourt);

// Quản lý Sân Con
router.get('/courts/:groupId/sub-courts', getSubCourts);
router.post('/courts/:groupId/sub-courts', addSubCourt);
router.put('/sub-courts/:courtId', updateSubCourt);
router.delete('/sub-courts/:courtId', deleteSubCourt);


// Quản lý Bookings
router.get('/bookings', getMyBookings);
router.get('/bookings/:id', getBookingById);
router.put('/bookings/:id/status', updateBookingStatus);
router.delete('/bookings/:id', cancelBooking);
router.delete('/bookings/:bookingId/slots/:detailId', cancelSlot);
router.put('/bookings/:bookingId/slots/:detailId/mark-refunded', markSlotAsRefunded);
router.put('/bookings/:id/mark-refunded', markBookingAsRefunded);

// Quản lý Doanh Thu
router.get('/revenue/stats', getRevenueStats);
router.get('/revenue/transactions', getRevenueTransactions);

module.exports = router;
