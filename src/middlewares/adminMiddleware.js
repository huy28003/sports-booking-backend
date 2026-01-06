const adminMiddleware = (req, res, next) => {
  try {

    if (!req.user) {
      return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    }

    if (req.user.userType !== 'admin') {
      return res.status(403).json({ 
        message: 'Truy cập bị từ chối. Chỉ admin mới có quyền này.' 
      });
    }
    next();
  } catch (error) {
    console.error('Admin middleware error:', error);
    return res.status(500).json({ message: 'Lỗi xác thực admin.' });
  }
};

module.exports = adminMiddleware;
