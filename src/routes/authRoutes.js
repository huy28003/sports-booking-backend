const express = require('express');
const { registerUser, loginUser, forgotPassword, resetPassword } = require('../controllers/authController');
const { getCurrentUser, changePassword } = require('../controllers/userController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Đăng ký tài khoản mới
router.post('/register', registerUser);

// Đăng nhập hệ thống
router.post('/login', loginUser);

// Quên mật khẩu - Gửi mail xác nhận
router.post('/forgot-password', forgotPassword);

// Đặt lại mật khẩu mới từ token
router.post('/reset-password/:token', resetPassword);

// Thay đổi mật khẩu (Yêu cầu đăng nhập)
router.post('/change-password', authMiddleware, changePassword);

// Lấy thông tin tài khoản hiện tại
router.get('/me', authMiddleware, getCurrentUser);

module.exports = router;
