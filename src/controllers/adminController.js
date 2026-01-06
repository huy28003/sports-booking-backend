const User = require('../models/User');
const Booking = require('../models/Booking');
const CourtGroup = require('../models/CourtGroup');
const Court = require('../models/Court');
const Payment = require('../models/Payment');
const Sport = require('../models/Sport');
const bcrypt = require('bcrypt');
const { updateExpiredBookings } = require('../services/bookingService');
// dashboard
const getDashboardStats = async (req, res) => {
  try {
    // Cập nhật trạng thái booking hết hạn 
    updateExpiredBookings();

    const totalUsers = await User.countDocuments();
    const totalBookings = await Booking.countDocuments({ status: { $ne: 'cancelled' } });
    const totalCourts = await Court.countDocuments();
    const totalCourtGroups = await CourtGroup.countDocuments();
// doanh thu
    const revenueResult = await Booking.aggregate([
      { $match: { status: { $in: ['confirmed', 'completed'] } } },
      { $group: { _id: null, total: { $sum: '$totalPrice' } } }
    ]);
    const totalRevenue = revenueResult.length > 0 ? revenueResult[0].total : 0;

    // lấy booking mới nhất
    const recentBookings = await Booking.find()
      .populate('userId', 'fullName email')
      .populate({
        path: 'courtId',
        populate: [
          { path: 'groupId', select: 'name' },
          { path: 'parentCourtId', select: 'name' }
        ]
      })
      .populate('details') 
      .sort({ createdAt: -1 })
      .limit(5);

    // số lượng đặt theo status
    const bookingsByStatus = await Booking.aggregate([
      { $group: { _id: '$status', count: { $count: {} } } }
    ]);

    // số lượng user theo type
    const usersByType = await User.aggregate([
      { $group: { _id: '$userType', count: { $count: {} } } }
    ]);

    res.status(200).json({
      totals: {
        users: totalUsers,
        bookings: totalBookings,
        courts: totalCourts,
        courtGroups: totalCourtGroups,
        revenue: totalRevenue
      },
      recentBookings,
      bookingsByStatus,
      usersByType
    });
  } catch (error) {
    console.error('Get dashboard stats error:', error);
    res.status(500).json({ message: 'Lỗi khi lấy thống kê dashboard.' });
  }
};

// thống kê do
const getRevenueStats = async (req, res) => {
  try {
    const { year } = req.query;
    const targetYear = year ? parseInt(year) : new Date().getFullYear();

    // 1. Thống kê doanh thu theo tháng 
    const monthlyRevenue = await Booking.aggregate([
      {
        $match: {
          status: { $in: ['confirmed', 'completed'] },
          $expr: {
            $eq: [{ $year: '$bookingDate' }, targetYear]
          }
        }
      },
      {
        $group: {
          _id: { $month: '$bookingDate' },
          total: { $sum: '$totalPrice' },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // 2. Thống kê doanh thu theo loại môn thể thao
    const revenueBySport = await Booking.aggregate([
      {
        $match: { status: { $in: ['confirmed', 'completed'] } }
      },
      {
        $group: {
          _id: '$courtSnapshot.sportType',
          revenue: { $sum: '$totalPrice' },
          bookings: { $sum: 1 }
        }
      },
      { $sort: { revenue: -1 } }
    ]);

    //  Các chỉ số 
    const totalRevenue = monthlyRevenue.reduce((acc, curr) => acc + curr.total, 0);
    const totalTransactions = monthlyRevenue.reduce((acc, curr) => acc + curr.count, 0);

    // Lấy doanh thu tháng này và trước
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentMonthData = monthlyRevenue.find(m => m._id === currentMonth);
    const lastMonthData = monthlyRevenue.find(m => m._id === (currentMonth === 1 ? 12 : currentMonth - 1));

    res.status(200).json({
      year: targetYear,
      monthlyRevenue,
      revenueBySport,
      summary: {
        totalRevenue,
        totalTransactions,
        currentMonthRevenue: currentMonthData?.total || 0,
        lastMonthRevenue: lastMonthData?.total || 0,
        
      }
    });
  } catch (error) {
    console.error('Get revenue stats error:', error);
    res.status(500).json({ message: 'Lỗi khi lấy thống kê doanh thu.' });
  }
};


// QUẢN LÝ NGƯỜI DÙNG

const getAllUsers = async (req, res) => {
  try {
    const { page = 1, limit = 10, role, search } = req.query;
    const query = {};

    // Lọc theo vai trò
    if (role) {
      query.userType = role;
    }

    // Tìm kiếm theo tên hoặc email
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }

    const users = await User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await User.countDocuments(query);

    res.status(200).json({
      users,
      totalPages: Math.ceil(count / limit),
      currentPage: parseInt(page),
      totalUsers: count
    });
  } catch (error) {
    console.error('Get all users error:', error);
    res.status(500).json({ message: 'Lỗi khi lấy danh sách users.' });
  }
};

const updateUserRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { userType } = req.body;

    if (!['guest', 'owner', 'admin'].includes(userType)) {
      return res.status(400).json({ message: 'Role không hợp lệ.' });
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { userType },
      { new: true }
    ).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy user.' });
    }

    res.status(200).json({ message: 'Cập nhật role thành công.', user });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({ message: 'Lỗi khi cập nhật role.' });
  }
};

const deleteUser = async (req, res) => {
  try {
    const { userId } = req.params;

    // Ngăn xóa chính mình
    if (userId === req.user.userId) {
      return res.status(400).json({ message: 'Không thể xóa tài khoản của chính mình.' });
    }

    const user = await User.findByIdAndDelete(userId);

    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy user.' });
    }

    res.status(200).json({ message: 'Xóa user thành công.' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ message: 'Lỗi khi xóa user.' });
  }
};

const createUser = async (req, res) => {
  try {
    const { fullName, email, phoneNumber, password, userType } = req.body;

    // Kiểm tra dữ liệu
    if (!fullName || !email || !password || !userType) {
      return res.status(400).json({ message: 'Thiếu thông tin bắt buộc.' });
    }

    // Kiểm tra loại người dùng
    if (!['guest', 'owner', 'admin'].includes(userType)) {
      return res.status(400).json({ message: 'Role không hợp lệ.' });
    }

    // Kiểm tra email đã tồn tại chưa
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'Email đã tồn tại trong hệ thống.' });
    }

    // Mã hóa mật khẩu
    const hashedPassword = await bcrypt.hash(password, 10);

    // Tạo người dùng mới
    const newUser = await User.create({
      fullName,
      email,
      phoneNumber,
      password: hashedPassword,
      userType
    });

    // Xóa mật khẩu khỏi response
    const userResponse = newUser.toObject();
    delete userResponse.password;

    res.status(201).json({ 
      message: 'Tạo user mới thành công.', 
      user: userResponse 
    });
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ message: 'Lỗi khi tạo user mới.' });
  }
};

// ============= QUẢN LÝ BOOKING =============

const getAllBookings = async (req, res) => {
  try {
    const { page = 1, limit = 10, status, paymentStatus, search, sportType } = req.query;
    const query = {};

    // Cập nhật trạng thái booking hết hạn (chạy ngầm)
    updateExpiredBookings();

    // Lọc theo loại sân
    if (sportType) {
      query['courtSnapshot.sportType'] = sportType;
    }

    // Lọc theo trạng thái booking
    if (status) {
      query.status = status;
    }

    // Lọc theo trạng thái thanh toán
    if (paymentStatus) {
      query.paymentStatus = paymentStatus;
    }

    const bookings = await Booking.find(query)
      .populate('userId', 'fullName email phoneNumber')
      .populate({
        path: 'courtId',
        populate: [
          { path: 'groupId', select: 'name address district province' },
          { path: 'parentCourtId', select: 'name' }
        ]
      })
      .populate('details') // Populate time slots from BookingDetail
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    // tìm kiếm booking theo tên user hoặc tên sân
    let filteredBookings = bookings;
    if (search) {
      filteredBookings = bookings.filter(booking => {
        const userName = booking.userId?.fullName?.toLowerCase() || '';
        const courtName = booking.courtId?.groupId?.name?.toLowerCase() || '';
        const searchLower = search.toLowerCase();
        return userName.includes(searchLower) || courtName.includes(searchLower);
      });
    }

    const count = await Booking.countDocuments(query);

    res.status(200).json({
      bookings: filteredBookings,
      totalPages: Math.ceil(count / limit),
      currentPage: parseInt(page),// đang ở trang bao nhiêu
      totalBookings: count
    });
  } catch (error) {
    console.error('Get all bookings error:', error);
    res.status(500).json({ message: 'Lỗi khi lấy danh sách bookings.' });
  }
};

const getBookingById = async (req, res) => {
  try {
    const { bookingId } = req.params;

    const booking = await Booking.findById(bookingId)
      .populate('userId', 'fullName email phoneNumber')
      .populate({
        path: 'courtId',
        populate: [
          { path: 'groupId' },
          { path: 'parentCourtId', select: 'name' }
        ]
      })
      .populate('details'); // Populate time slots

    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking.' });
    }

    // Lấy thông tin thanh toán nếu có
    const payment = await Payment.findOne({ bookingId: booking._id });

    res.status(200).json({ booking, payment });
  } catch (error) {
    console.error('Get booking by ID error:', error);
    res.status(500).json({ message: 'Lỗi khi lấy thông tin booking.' });
  }
};

const updateBookingStatus = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const { status } = req.body;

    if (!['pending', 'confirmed', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái không hợp lệ.' });
    }

    const booking = await Booking.findByIdAndUpdate(
      bookingId,
      { status },
      { new: true }
    ).populate('userId', 'fullName email')
      .populate({
        path: 'courtId',
        populate: { path: 'groupId' }
      });

    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking.' });
    }

    res.status(200).json({ message: 'Cập nhật trạng thái thành công.', booking });
  } catch (error) {
    console.error('Update booking status error:', error);
    res.status(500).json({ message: 'Lỗi khi cập nhật trạng thái booking.' });
  }
};

const cancelBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;

    const booking = await Booking.findByIdAndUpdate(
      bookingId,
      { status: 'cancelled' },
      { new: true }
    );

    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking.' });
    }

    res.status(200).json({ message: 'Hủy booking thành công.', booking });
  } catch (error) {
    console.error('Cancel booking error:', error);
    res.status(500).json({ message: 'Lỗi khi hủy booking.' });
  }
};

// Tạo booking mới thủ công bởi Admin
const createBooking = async (req, res) => {
  try {
    const { userId, courtId, bookingDate, totalPrice, paymentStatus, status } = req.body;

    if (!userId || !courtId || !bookingDate) {
      return res.status(400).json({ message: 'Thiếu thông tin bắt buộc (User, Sân, Ngày).' });
    }

    // Lấy thông tin User và Court để tạo snapshot
    const [user, court] = await Promise.all([
      User.findById(userId),
      Court.findById(courtId).populate('groupId')
    ]);

    if (!user) return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    if (!court) return res.status(404).json({ message: 'Không tìm thấy sân con.' });

    const newBooking = await Booking.create({
      userId,
      courtId,
      bookingDate,
      totalPrice: totalPrice || 0,
      totalHours: 1, // Mặc định 1 giờ nếu tạo thủ công đơn giản
      paymentStatus: paymentStatus || 'pending',
      status: status || 'confirmed',
      userSnapshot: {
        fullName: user.fullName,
        email: user.email,
        phoneNumber: user.phoneNumber
      },
      courtSnapshot: {
        courtName: court.name,
        courtGroupName: court.groupId?.name || 'N/A',
        address: court.groupId?.address || 'N/A',
        sportType: court.groupId?.type?.[0]?.name || 'Khác'
      }
    });

    res.status(201).json({ message: 'Tạo booking mới thành công.', booking: newBooking });
  } catch (error) {
    console.error('Create booking error:', error);
    res.status(500).json({ message: 'Lỗi khi tạo booking.' });
  }
};

// Cập nhật thông tin booking (Toàn bộ)
const updateBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const updateData = req.body;

    const booking = await Booking.findByIdAndUpdate(
      bookingId,
      updateData,
      { new: true }
    ).populate('userId', 'fullName email')
      .populate({
        path: 'courtId',
        populate: { path: 'groupId' }
      });

    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking.' });
    }

    res.status(200).json({ message: 'Cập nhật booking thành công.', booking });
  } catch (error) {
    console.error('Update booking error:', error);
    res.status(500).json({ message: 'Lỗi khi cập nhật booking.' });
  }
};

// Xóa cứng booking khỏi DB
const deleteBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;

    const booking = await Booking.findByIdAndDelete(bookingId);

    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking.' });
    }

    // Xóa cả payment liên quan nếu có
    await Payment.deleteMany({ bookingId });

    res.status(200).json({ message: 'Xóa booking và dữ liệu thanh toán liên quan thành công.' });
  } catch (error) {
    console.error('Delete booking error:', error);
    res.status(500).json({ message: 'Lỗi khi xóa booking.' });
  }
};

// ============= quản lý sân =============

const getAllCourtGroups = async (req, res) => {
  try {
    const { page = 1, limit = 10, type, search } = req.query;
    const query = {};

    // Lọc theo loại
    if (type) {
      const cleanedType = type.replace(/^(Sân|Loại sân)\s+/i, '').trim();
      const sport = await Sport.findOne({ name: { $regex: cleanedType, $options: 'i' } });
      if (sport) {
        const timeConfigs = await require('../models/TimeConfig').find({
          sportType: sport._id,
          isActive: true
        }).distinct('courtGroupId');
        
        query._id = { $in: timeConfigs };
      } else {
        query._id = new mongoose.Types.ObjectId(); 
      }
    }

    // Tìm kiếm theo tên hoặc địa điểm
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { address: { $regex: search, $options: 'i' } },
        { district: { $regex: search, $options: 'i' } },
        { province: { $regex: search, $options: 'i' } }
      ];
    }

    const courtGroups = await CourtGroup.find(query)
      .populate('createdBy', 'fullName email')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .lean();

    const count = await CourtGroup.countDocuments(query);

    res.status(200).json({
      courtGroups,
      totalPages: Math.ceil(count / limit),
      currentPage: parseInt(page),
      totalCourtGroups: count
    });
  } catch (error) {
    console.error('Get all court groups error:', error);
    res.status(500).json({ message: 'Lỗi khi lấy danh sách sân.' });
  }

};

const getCourtGroupById = async (req, res) => {
  try {
    const { courtId } = req.params;
    const courtGroup = await CourtGroup.findById(courtId)
      .populate('createdBy', 'fullName email phoneNumber');

    if (!courtGroup) {
      return res.status(404).json({ message: 'Không tìm thấy sân.' });
    }

    res.status(200).json(courtGroup);
  } catch (error) {
    console.error('Get court group by id error:', error);
    res.status(500).json({ message: 'Lỗi khi lấy thông tin sân.' });
  }

};

const getSubCourtsByGroupId = async (req, res) => {
  try {
    const { groupId } = req.params;
    const courts = await Court.find({ groupId });
    res.status(200).json(courts);
  } catch (error) {
    console.error('Get sub-courts error:', error);
    res.status(500).json({ message: 'Lỗi khi lấy danh sách sân con.' });
  }
};

// Cập nhật trạng thái nhóm sân (duyệt/từ chối)
const updateCourtStatus = async (req, res) => {
  try {
    const { courtId } = req.params;
    const { status } = req.body;

    if (!['pending', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái không hợp lệ.' });
    }

    const courtGroup = await CourtGroup.findByIdAndUpdate(
      courtId,
      { status },
      { new: true }
    ).populate('createdBy', 'fullName email');

    if (!courtGroup) {
      return res.status(404).json({ message: 'Không tìm thấy sân.' });
    }

    res.status(200).json({ 
      message: `Cập nhật trạng thái sân thành ${status}.`, 
      courtGroup 
    });
  } catch (error) {
    console.error('Update court status error:', error);
    res.status(500).json({ message: 'Lỗi khi cập nhật trạng thái sân.' });
  }
};

const deleteCourtGroup = async (req, res) => {
  try {
    const { courtId } = req.params;

    // Đầu tiên, xóa tất cả sân thuộc nhóm này
    await Court.deleteMany({ groupId: courtId });

    // Sau đó xóa nhóm sân
    const courtGroup = await CourtGroup.findByIdAndDelete(courtId);

    if (!courtGroup) {
      return res.status(404).json({ message: 'Không tìm thấy sân.' });
    }

    res.status(200).json({ message: 'Xóa sân thành công.' });
  } catch (error) {
    console.error('Delete court group error:', error);
    res.status(500).json({ message: 'Lỗi khi xóa sân.' });
  }
};

module.exports = {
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
};
