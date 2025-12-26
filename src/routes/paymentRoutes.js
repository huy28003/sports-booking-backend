const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const authMiddleware = require('../middlewares/authMiddleware');

// Create payment URL (public for demo - in production should be protected)
router.post('/create', paymentController.createPaymentUrl);


// VNPay callback (public - VNPay will call this)
router.get('/vnpay-return', paymentController.vnpayReturn);

// VNPay IPN (public - VNPay will call this)
router.get('/vnpay-ipn', paymentController.vnpayIpn);

// Get payment status (protected)
router.get('/status/:bookingId', authMiddleware, paymentController.getPaymentStatus);

module.exports = router;

