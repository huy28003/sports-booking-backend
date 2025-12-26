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

// POST /api/bookings
router.post('/', createBooking); 

// GET /api/bookings/user/:userId
router.get('/user/:userId', getBookingsByUser);

// GET /api/bookings/available-slots
router.get('/available-slots', getAvailableTimeSlots);

// GET /api/bookings/:bookingId/details
router.get('/:bookingId/details', getBookingDetails);

// PUT /api/bookings/:id - Update booking
router.put('/:id', updateBooking);

// PATCH /api/bookings/:id/cancel - Cancel entire booking
router.patch('/:id/cancel', cancelBooking);

// PATCH /api/bookings/:bookingId/details/:detailId/cancel - Cancel single slot
router.patch('/:bookingId/details/:detailId/cancel', cancelSlot);

module.exports = router;
