const ownerMiddleware = (req, res, next) => {
  try {
    // Check if user is authenticated (authMiddleware should run before this)
    if (!req.user) {
      return res.status(401).json({ message: 'Chưa đăng nhập' });
    }

    // Check if user has owner or admin role
    if (req.user.userType !== 'owner' && req.user.userType !== 'admin') {
      return res.status(403).json({ 
        message: 'Không có quyền truy cập. Chỉ chủ sân hoặc admin mới có thể vào.' 
      });
    }

    next();
  } catch (error) {
    console.error('Owner middleware error:', error);
    return res.status(500).json({ message: 'Lỗi xác thực quyền' });
  }
};

module.exports = ownerMiddleware;
