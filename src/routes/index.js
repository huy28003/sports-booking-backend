const express = require('express');
const router = express.Router();

// Import routes
const authRoutes = require('./authRoutes');
const sportRoutes = require('./sportRoutes');
const courtRoutes = require('./courtRoutes');
const ownerRoutes = require('./ownerRoutes');
const bookingRoutes = require('./bookingRoutes');
const adminRoutes = require('./adminRoutes');
const paymentRoutes = require('./paymentRoutes');
const timeConfigRoutes = require('./timeConfigRoutes'); // NEW

// Use routes
router.use('/auth', authRoutes);
router.use('/sports', sportRoutes);
router.use('/courts', courtRoutes);
router.use('/owner', ownerRoutes);
router.use('/bookings', bookingRoutes);
router.use('/admin', adminRoutes);
router.use('/payments', paymentRoutes);
router.use('/time-configs', timeConfigRoutes); // NEW - TimeConfig routes

module.exports = router;
