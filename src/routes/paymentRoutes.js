const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const authMiddleware = require('../middlewares/authMiddleware');

// Tạo URL thanh toán (VNPay)
router.post('/create', paymentController.createPaymentUrl);
// Callback xử lý kết quả trả về từ VNPay (Frontend)
router.get('/vnpay-return', paymentController.vnpayReturn);
// IPN xử lý kết quả trả về từ VNPay (Backend to Backend)
router.get('/vnpay-ipn', paymentController.vnpayIpn);
// Kiểm tra trạng thái thanh toán của một booking
router.get('/status/:bookingId', authMiddleware, paymentController.getPaymentStatus);

module.exports = router;

