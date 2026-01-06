const CourtGroup = require('../models/CourtGroup');
const Court = require('../models/Court');
const Booking = require('../models/Booking');
const BookingDetail = require('../models/BookingDetail');
const TimeConfig = require('../models/TimeConfig');
const Payment = require('../models/Payment');
const BookingHistory = require('../models/BookingHistory');
const { updateExpiredBookings } = require('../services/bookingService');

// Lấy thống kê dashboard cho owner
const getDashboardStats = async (req, res) => {
  try {
    const ownerId = req.user._id;

    // Cập nhật trạng thái booking hết hạn
    updateExpiredBookings();

    // Lấy nhóm sân của owner
    const ownerCourts = await CourtGroup.find({ createdBy: ownerId });
    const courtGroupIds = ownerCourts.map(cg => cg._id);
    
    // Lấy tất cả sân con thuộc các nhóm sân này
    const courts = await Court.find({ 
      groupId: { $in: courtGroupIds } 
    });
    const courtIds = courts.map(c => c._id);

    // Lấy toàn bộ bookings của các sân này
    const bookings = await Booking.find({
      courtId: { $in: courtIds }
    });

    // Thống kê theo đơn đặt sân (Bookings)
    const pendingBookings = bookings.filter(b => b.status === 'pending').length;
    const confirmedBookings = bookings.filter(b => ['confirmed', 'completed'].includes(b.status)).length;
    const cancelledBookings = bookings.filter(b => b.status === 'cancelled').length;

    // Tổng số đơn "đang hoạt động" hoặc "thành công" (không tính đơn hủy)
    const totalBookings = pendingBookings + confirmedBookings;

    // Tính doanh thu từ các booking đã xác nhận hoặc hoàn tất
    const totalRevenue = bookings
      .filter(b => ['confirmed', 'completed'].includes(b.status))
      .reduce((sum, b) => sum + (b.totalPrice || 0), 0);

    // Lấy 10 booking gần nhất kèm theo chi tiết khung giờ
    const recentBookings = await Booking.find({ 
      courtId: { $in: courtIds } 
    })
      .populate('userId', 'fullName email phoneNumber')
      .populate({
        path: 'courtId',
        select: 'name parentCourtId groupId',
        populate: [
          { path: 'parentCourtId', select: 'name' },
          { path: 'groupId', select: 'name' }
        ]
      })
      .populate({
        path: 'details',
        select: 'timeSlot slotPrice status' // Đảm bảo lấy field status của slot
      })
      .sort({ createdAt: -1 })
      .limit(10);

    return res.status(200).json({
      totalCourtGroups: ownerCourts.length,
      totalCourts: courts.length,
      totalBookings, // Chỉ đếm đơn không hủy
      totalRevenue,
      bookingStats: {
        pending: pendingBookings,
        confirmed: confirmedBookings,
        cancelled: cancelledBookings
      },
      recentBookings
    });
  } catch (error) {
    console.error('Error getting owner stats:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Lấy danh sách nhóm sân của owner
const getMyCourts = async (req, res) => {
  try {
    const ownerId = req.user._id;
    const { page = 1, limit = 10, status } = req.query;

    const query = { createdBy: ownerId };
    if (status) query.status = status;

    const courtGroups = await CourtGroup.find(query)
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await CourtGroup.countDocuments(query);

    return res.status(200).json({
      courtGroups,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      total
    });
  } catch (error) {
    console.error('Error getting owner courts:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }

};

// Lấy nhóm sân theo ID
const getCourtGroupById = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { id } = req.params;

    let query = { _id: id };
    if (userType !== 'admin') {
      query.createdBy = userId;
    }

    const courtGroup = await CourtGroup.findOne(query);

    if (!courtGroup) {
      return res.status(404).json({ message: 'Không tìm thấy sân hoặc bạn không có quyền' });
    }

    return res.status(200).json(courtGroup);
  } catch (error) {
    console.error('Error getting court group:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Thêm sân mới (chờ duyệt)
const addCourt = async (req, res) => {
  try {
    const ownerId = req.user._id;
    const courtGroupData = req.body;

    // Validation: Kiểm tra các trường bắt buộc
    const requiredFields = ['name', 'address', 'district', 'province', 'phoneNumber'];
    const missingFields = requiredFields.filter(field => {
      const val = courtGroupData[field];
      return !val || (typeof val === 'string' && !val.trim());
    });
    
    if (missingFields.length > 0) {
      return res.status(400).json({ 
        message: `Thiếu thông tin bắt buộc: ${missingFields.join(', ')}` 
      });
    }

    // Xử lý ảnh được upload
    const images = req.files?.map(file => `/uploads/courts/${file.filename}`) || [];

    const newCourtGroup = await CourtGroup.create({
      ...courtGroupData,
      images, // Thêm đường dẫn ảnh đã upload
      createdBy: ownerId,
      status: 'pending' // Cần admin phê duyệt
    });

    // Populate references for return
    await newCourtGroup.populate('createdBy', 'fullName email');

    return res.status(201).json({
      message: 'Sân đã được tạo và đang chờ admin phê duyệt',
      courtGroup: newCourtGroup
    });
  } catch (error) {
    console.error('Error adding court:', error);
    return res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

// Cập nhật sân
const updateCourt = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { id } = req.params;
    const updates = req.body;

    let query = { _id: id };
    if (userType !== 'admin') {
      query.createdBy = userId;
    }

    const courtGroup = await CourtGroup.findOne(query);
    
    if (!courtGroup) {
      return res.status(404).json({ message: 'Không tìm thấy sân hoặc bạn không có quyền' });
    }

    Object.assign(courtGroup, updates);
    await courtGroup.save();

    return res.status(200).json({
      message: 'Cập nhật sân thành công',
      courtGroup
    });
  } catch (error) {
    console.error('Error updating court:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Xóa sân
const deleteCourt = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { id } = req.params;

    let query = { _id: id };
    if (userType !== 'admin') {
      query.createdBy = userId;
    }

    const courtGroup = await CourtGroup.findOne(query);
    
    if (!courtGroup) {
      return res.status(404).json({ message: 'Không tìm thấy sân hoặc bạn không có quyền' });
    }

    // Xóa các sân liên quan
    await Court.deleteMany({ groupId: id });
    
    // Xóa nhóm sân
    await CourtGroup.findByIdAndDelete(id);

    return res.status(200).json({ message: 'Xóa sân thành công' });
  } catch (error) {
    console.error('Error deleting court:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Lấy bookings cho sân của owner
const getMyBookings = async (req, res) => {
  try {
    const ownerId = req.user._id;
    const { page = 1, limit = 10, status } = req.query;

    // Cập nhật trạng thái booking hết hạn
    updateExpiredBookings();

    // Lấy nhóm sân của owner
    const ownerCourts = await CourtGroup.find({ createdBy: ownerId });
    
    const courtGroupIds = ownerCourts.map(cg => cg._id);
    
    // Lấy tất cả sân
    const courts = await Court.find({ 
      groupId: { $in: courtGroupIds } 
    });
    
    const courtIds = courts.map(c => c._id);

    // Xây dựng query
    const query = { courtId: { $in: courtIds } };
    if (status) query.status = status;

    const bookings = await Booking.find(query)
      .populate('userId', 'fullName email phoneNumber')
      .populate({
        path: 'courtId',
        select: 'name parentCourtId groupId',
        populate: [
          { path: 'parentCourtId', select: 'name' },
          { path: 'groupId', select: 'name' }
        ]
      })
      .populate('details') // Populate time slots from BookingDetail
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Booking.countDocuments(query);

    return res.status(200).json({
      bookings,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      total
    });
  } catch (error) {
    console.error('Error getting owner bookings:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Lấy booking theo ID (nếu thuộc sân của owner)
const getBookingById = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { id } = req.params;

    const booking = await Booking.findById(id)
      .populate('userId', 'fullName email phoneNumber')
      .populate({
        path: 'courtId',
        select: 'name groupId parentCourtId',
        populate: [
          { path: 'groupId', select: 'name' },
          { path: 'parentCourtId', select: 'name' }
        ]
      })
      .populate('details'); // Populate time slots

    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking' });
    }

    // Nếu không phải admin, kiểm tra quyền sở hữu qua courtGroup
    if (userType !== 'admin') {
      const courtGroup = await CourtGroup.findOne({
        _id: booking.courtId.groupId,
        createdBy: userId
      });

      if (!courtGroup) {
        return res.status(403).json({ message: 'Bạn không có quyền xem booking này' });
      }
    }

    return res.status(200).json(booking);
  } catch (error) {
    console.error('Error getting booking:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Cập nhật trạng thái booking
const updateBookingStatus = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { id } = req.params;
    const { status } = req.body;

    if (!['pending', 'confirmed', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái không hợp lệ' });
    }

    const booking = await Booking.findById(id).populate('courtId', 'groupId');
    
    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking' });
    }

    // Kiểm tra quyền sở hữu nếu không phải admin
    if (userType !== 'admin') {
      const courtGroup = await CourtGroup.findOne({
        _id: booking.courtId.groupId,
        createdBy: userId
      });
      if (!courtGroup) {
        return res.status(403).json({ message: 'Bạn không có quyền' });
      }
    }

    booking.status = status;
    if (status === 'confirmed') {
      // Nếu owner duyệt thủ công, coi như đã thanh toán 100%
      booking.paymentStatus = 'paid';
      booking.depositPaid = true;
      booking.remainingPaid = true;
      booking.remainingAmount = 0;
    } else if (status === 'cancelled') {
      // 1. Lấy danh sách slot đang hoạt động để tính tiền hoàn
      const activeDetails = await BookingDetail.find({
        bookingId: id,
        status: 'active'
      });

      // Calculate refund amount only if already paid
      const isPaid = booking.paymentStatus === 'paid' || booking.depositPaid;
      const refundAmount = isPaid ? activeDetails.reduce((sum, d) => sum + d.slotPrice, 0) : 0;

      booking.totalPrice = 0;
      booking.cancelledAt = new Date();
      booking.cancelledBy = userType === 'admin' ? 'admin' : 'owner';
      booking.refundAmount = (booking.refundAmount || 0) + refundAmount;
      
      // Giải phóng các khung giờ trong BookingDetail
      await BookingDetail.updateMany(
        { bookingId: id, status: 'active' },
        { 
          status: 'cancelled',
          cancelledAt: new Date(),
          cancelledBy: userType === 'admin' ? 'admin' : 'owner'
        }
      );
    }
    await booking.save();

    return res.status(200).json({
      message: 'Cập nhật trạng thái thành công',
      booking
    });
  } catch (error) {
    console.error('Error updating booking status:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Hủy booking
const cancelBooking = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { id } = req.params;

    const booking = await Booking.findById(id).populate('courtId', 'groupId');
    
    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking' });
    }

    // Check ownership if not admin
    if (userType !== 'admin') {
      const courtGroup = await CourtGroup.findOne({
        _id: booking.courtId.groupId,
        createdBy: userId
      });

      if (!courtGroup) {
        return res.status(403).json({ message: 'Bạn không có quyền' });
      }
    }

    // 1. Lấy danh sách slot đang hoạt động để tính tiền hoàn
    const activeDetails = await BookingDetail.find({
      bookingId: id,
      status: 'active'
    });

    // Calculate refund amount only if already paid
    const isPaid = booking.paymentStatus === 'paid' || booking.depositPaid;
    const refundAmount = isPaid ? activeDetails.reduce((sum, d) => sum + d.slotPrice, 0) : 0;

    // 2. Giải phóng các khung giờ
    await BookingDetail.updateMany(
      { bookingId: id, status: 'active' },
      {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelledBy: userType === 'admin' ? 'admin' : 'owner'
      }
    );

    // 3. Cập nhật Booking Master
    booking.status = 'cancelled';
    booking.totalPrice = 0;
    booking.cancelledAt = new Date();
    booking.cancelledBy = userType === 'admin' ? 'admin' : 'owner';
    booking.refundAmount = (booking.refundAmount || 0) + refundAmount;
    await booking.save();

    // 4. Ghi lại lịch sử
    await BookingHistory.create({
      bookingId: id,
      action: 'cancelled',
      performedBy: {
        userId: userId,
        userType: userType
      },
      changes: {
        previousStatus: 'confirmed',
        newStatus: 'cancelled'
      },
      reason: userType === 'admin' ? 'Admin cancelled booking' : 'Owner cancelled booking',
      metadata: {
        refundAmount: refundAmount,
        cancelledSlots: activeDetails.length
      },
      timestamp: new Date()
    });

    return res.status(200).json({
      message: 'Hủy booking thành công'
    });
  } catch (error) {
    console.error('Error cancelling booking:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Hủy từng slot đơn lẻ (cho Owner/Admin)
const cancelSlot = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { bookingId, detailId } = req.params;

    const booking = await Booking.findById(bookingId).populate('courtId', 'groupId');
    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking' });
    }

    // Kiểm tra quyền sở hữu nếu không phải admin
    if (userType !== 'admin') {
      const courtGroup = await CourtGroup.findOne({
        _id: booking.courtId.groupId,
        createdBy: userId
      });
      if (!courtGroup) {
        return res.status(403).json({ message: 'Bạn không có quyền' });
      }
    }

    const detail = await BookingDetail.findById(detailId);
    if (!detail || detail.bookingId.toString() !== bookingId) {
      return res.status(404).json({ message: 'Không tìm thấy khung giờ' });
    }

    if (detail.status === 'cancelled') {
      return res.status(400).json({ message: 'Khung giờ này đã bị hủy trước đó' });
    }

    // Hủy khung giờ này
    detail.status = 'cancelled';
    detail.cancelledAt = new Date();
    detail.cancelledBy = userType;
    await detail.save();

    // Tính toán lại tổng tiền và refund
    const activeDetails = await BookingDetail.find({
      bookingId,
      status: 'active'
    });

    const isPaid = booking.paymentStatus === 'paid' || booking.depositPaid;
    
    // Nếu đơn đã trả tiền, cộng thêm vào refundAmount
    if (isPaid) {
      booking.refundAmount = (booking.refundAmount || 0) + detail.slotPrice;
    }

    // Cập nhật lại tổng tiền (chỉ tính tiền các slot còn lại)
    booking.totalHours = activeDetails.length;
    booking.totalPrice = activeDetails.reduce((sum, d) => sum + d.slotPrice, 0);

    // Nếu không còn khung giờ nào hoạt động, hủy luôn cả đơn to
    if (activeDetails.length === 0) {
      booking.status = 'cancelled';
      booking.cancelledAt = new Date();
      booking.totalPrice = 0;
    }

    await booking.save();

    // Ghi lịch sử
    await BookingHistory.create({
      bookingId,
      action: 'modified',
      performedBy: {
        userId,
        userType
      },
      reason: 'Owner/Admin cancelled single slot',
      metadata: {
        cancelledSlot: `${detail.timeSlot.startTime}-${detail.timeSlot.endTime}`,
        refundAmount: isPaid ? detail.slotPrice : 0,
        remainingSlots: activeDetails.length
      },
      timestamp: new Date()
    });

    res.status(200).json({
      message: 'Hủy khung giờ thành công',
      detail,
      booking
    });
  } catch (error) {
    console.error('Error cancelling slot:', error);
    res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

// Xác nhận đã hoàn tiền cho một khung giờ lẻ
const markSlotAsRefunded = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { bookingId, detailId } = req.params;

    const booking = await Booking.findById(bookingId).populate('courtId', 'groupId');
    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking' });
    }

    // Kiểm tra quyền sở hữu
    if (userType !== 'admin') {
      const courtGroup = await CourtGroup.findOne({
        _id: booking.courtId.groupId,
        createdBy: userId
      });
      if (!courtGroup) {
        return res.status(403).json({ message: 'Bạn không có quyền' });
      }
    }

    const detail = await BookingDetail.findById(detailId);
    if (!detail || detail.bookingId.toString() !== bookingId) {
      return res.status(404).json({ message: 'Không tìm thấy khung giờ' });
    }

    if (detail.status !== 'cancelled') {
      return res.status(400).json({ message: 'Chỉ có thể hoàn tiền cho khung giờ đã bị hủy' });
    }

    detail.isRefunded = true;
    detail.refundedAt = new Date();
    await detail.save();

    // Kiểm tra nếu tất cả các slot bị hủy đều đã được hoàn tiền, 
    // thì có thể đánh dấu booking là refunded (tùy nhu cầu, ở đây ta cứ để booking level riêng)

    res.status(200).json({
      message: 'Xác nhận hoàn tiền khung giờ thành công',
      detail
    });
  } catch (error) {
    console.error('Error marking slot as refunded:', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
};


//  QUẢN LÝ SÂN CON =

// Lấy sân con của một nhóm
const getSubCourts = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { groupId } = req.params;

    // Check ownership if not admin
    if (userType !== 'admin') {
      const courtGroup = await CourtGroup.findOne({ _id: groupId, createdBy: userId });
      if (!courtGroup) {
        return res.status(403).json({ message: 'Bạn không có quyền hoặc sân không tồn tại' });
      }
    }

    const courts = await Court.find({ groupId });
    return res.status(200).json(courts);
  } catch (error) {
    console.error('Error getting sub-courts:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Thêm sân con
const addSubCourt = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { groupId } = req.params;
    const { name, capacity, parentCourtId } = req.body;

    // Validation
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Tên sân con không được để trống' });
    }

    // Check ownership if not admin
    if (userType !== 'admin') {
      const courtGroup = await CourtGroup.findOne({ _id: groupId, createdBy: userId });
      if (!courtGroup) {
        return res.status(403).json({ message: 'Bạn không có quyền hoặc sân không tồn tại' });
      }
    }

    const newCourt = await Court.create({
      groupId,
      name: name.trim(),
      capacity: capacity || '',
      parentCourtId: parentCourtId || null
    });

    // If has parent, update parent's childCourtIds
    if (parentCourtId) {
      await Court.findByIdAndUpdate(parentCourtId, {
        $addToSet: { childCourtIds: newCourt._id }
      });
    }
    console.log('Sub-court created successfully:', newCourt._id);

    return res.status(201).json({
      message: 'Thêm sân con thành công',
      court: newCourt
    });
  } catch (error) {
    console.error('=== ERROR adding sub-court ===');
    console.error('Error message:', error.message);
    return res.status(500).json({ 
      message: 'Lỗi server',
      error: error.message 
    });
  }
};

// Cập nhật sân con
const updateSubCourt = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { courtId } = req.params;
    const { name, capacity, isActive, parentCourtId } = req.body;

    // Tìm sân và populate group để kiểm tra owner
    const court = await Court.findById(courtId).populate('groupId');
    
    if (!court) {
      return res.status(404).json({ message: 'Không tìm thấy sân con' });
    }

    // Kiểm tra quyền sở hữu qua groupId nếu không phải admin
    if (userType !== 'admin' && court.groupId.createdBy.toString() !== userId.toString()) {
      return res.status(403).json({ message: 'Bạn không có quyền' });
    }

    if (name) court.name = name.trim();
    if (capacity !== undefined) court.capacity = capacity;
    if (isActive !== undefined) court.isActive = isActive;
    
    // Handle parent change
    if (parentCourtId !== undefined) {
      const oldParentId = court.parentCourtId;
      const newParentId = parentCourtId || null;
      
      if (oldParentId?.toString() !== newParentId?.toString()) {
        // Remove from old parent
        if (oldParentId) {
          await Court.findByIdAndUpdate(oldParentId, {
            $pull: { childCourtIds: court._id }
          });
        }
        // Add to new parent
        if (newParentId) {
          await Court.findByIdAndUpdate(newParentId, {
            $addToSet: { childCourtIds: court._id }
          });
        }
        court.parentCourtId = newParentId;
      }
    }

    await court.save();

    return res.status(200).json({
      message: 'Cập nhật sân con thành công',
      court
    });
  } catch (error) {
    console.error('Error updating sub-court:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Xóa sân con
const deleteSubCourt = async (req, res) => {
  try {
    const userId = req.user._id;
    const userType = req.user.userType;
    const { courtId } = req.params;

    // Find court and populate group to check owner
    const court = await Court.findById(courtId).populate('groupId');
    
    if (!court) {
      return res.status(404).json({ message: 'Không tìm thấy sân con' });
    }

    // Check ownership via groupId if not admin
    if (userType !== 'admin' && court.groupId.createdBy.toString() !== userId.toString()) {
      return res.status(403).json({ message: 'Bạn không có quyền' });
    }

    await Court.findByIdAndDelete(courtId);

    return res.status(200).json({ message: 'Xóa sân con thành công' });
  } catch (error) {
    console.error('Error deleting sub-court:', error);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Mark booking as refunded (manual refund confirmation)
const markBookingAsRefunded = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const userType = req.user.userType;

    // Find booking and populate court info
    const booking = await Booking.findById(id).populate('courtId', 'name groupId');
    
    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking' });
    }

    // Verify ownership if not admin
    if (userType !== 'admin') {
      const courtGroup = await CourtGroup.findOne({
        _id: booking.courtId.groupId,
        createdBy: userId
      });

      if (!courtGroup) {
        return res.status(403).json({ message: 'Bạn không có quyền xử lý booking này' });
      }
    }

    // Validate booking status
    if (booking.status !== 'cancelled') {
      return res.status(400).json({ message: 'Chỉ có thể xác nhận hoàn tiền cho booking đã hủy' });
    }

    // Validate refund amount - check if there was any payment
    if (booking.paymentStatus === 'pending' && (!booking.depositPaid)) {
       return res.status(400).json({ message: 'Booking này chưa thanh toán, không có tiền cần hoàn' });
    }

    // Check if already refunded
    if (booking.paymentStatus === 'refunded') {
      return res.status(400).json({ message: 'Booking này đã được xác nhận hoàn tiền rồi' });
    }

    // Update booking status
    booking.paymentStatus = 'refunded';
    booking.refundedAt = new Date();
    booking.refundedBy = userId;
    await booking.save();

    // Update all related payments to refunded
    await Payment.updateMany(
      { bookingId: id, status: 'success' },
      { 
        status: 'refunded',
        refundDate: new Date()
      }
    );

    // Update all cancelled details to isRefunded
    await BookingDetail.updateMany(
      { bookingId: id, status: 'cancelled' },
      {
        isRefunded: true,
        refundedAt: new Date()
      }
    );

    return res.status(200).json({
      message: 'Đã xác nhận hoàn tiền thành công',
      booking
    });
  } catch (error) {
    console.error('Error marking booking as refunded:', error);
    return res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};



// ============= QUẢN LÝ DOANH THU =============

// Lấy thống kê doanh thu
const getRevenueStats = async (req, res) => {
  try {
    const ownerId = req.user._id;
    const { startDate, endDate } = req.query;

    console.log(`[Revenue] Stats request from Owner: ${ownerId}, Period: ${startDate} to ${endDate}`);

    // Parse dates more robustly
    const start = startDate ? new Date(startDate) : new Date(new Date().setDate(new Date().getDate() - 30));
    
    let end;
    if (endDate) {
      end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
    } else {
      end = new Date();
      end.setHours(23, 59, 59, 999);
    }
    
    start.setHours(0, 0, 0, 0);

    // Lấy sân của owner
    const ownerCourts = await CourtGroup.find({ 
      createdBy: ownerId
    });
    
    if (ownerCourts.length === 0) {
      console.log(`[Revenue] No approved court groups found for owner ${ownerId}`);
      return res.status(200).json({
        totalRevenue: 0,
        totalBookings: 0,
        averagePerBooking: 0,
        compareWithPrevious: 0,
        dailyRevenue: [],
        topCourts: []
      });
    }

    const courtGroupIds = ownerCourts.map(cg => cg._id);
    const courts = await Court.find({ groupId: { $in: courtGroupIds } });
    const courtIds = courts.map(c => c._id);

    console.log(`[Revenue] Found ${courtIds.length} sub-courts for owner ${ownerId}`);
    console.log(`[Revenue] Date range: ${start.toISOString()} - ${end.toISOString()}`);

    // Truy vấn bookings - Sử dụng cả confirmed và completed
    const bookings = await Booking.find({
      courtId: { $in: courtIds },
      status: { $in: ['confirmed', 'completed'] },
      createdAt: { $gte: start, $lte: end }
    }).populate('courtId', 'name');

    console.log(`[Revenue] Found ${bookings.length} valid bookings in period`);

    // Tính tổng doanh thu
    const totalRevenue = bookings.reduce((sum, b) => sum + (b.totalPrice || 0), 0);
    const totalBookings = bookings.length;
    const averagePerBooking = totalBookings > 0 ? totalRevenue / totalBookings : 0;

    // Tính doanh thu theo ngày
    const dailyRevenue = {};
    bookings.forEach(b => {
      const date = new Date(b.createdAt).toISOString().split('T')[0];
      dailyRevenue[date] = (dailyRevenue[date] || 0) + b.totalPrice;
    });

    const dailyRevenueArray = Object.entries(dailyRevenue)
      .map(([date, revenue]) => ({ date, revenue }))
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    // Top 5 sân theo doanh thu
    const courtRevenue = {};
    bookings.forEach(b => {
      const courtName = b.courtId?.name || 'Sân đã xóa';
      courtRevenue[courtName] = (courtRevenue[courtName] || 0) + b.totalPrice;
    });

    const topCourts = Object.entries(courtRevenue)
      .map(([courtName, revenue]) => ({ courtName, revenue }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    // So sánh với kỳ trước
    const periodDuration = end.getTime() - start.getTime();
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - periodDuration);

    const prevBookings = await Booking.find({
      courtId: { $in: courtIds },
      status: { $in: ['confirmed', 'completed'] },
      createdAt: { $gte: prevStart, $lte: prevEnd }
    });

    const prevRevenue = prevBookings.reduce((sum, b) => sum + (b.totalPrice || 0), 0);
    const compareWithPrevious = prevRevenue > 0 
      ? ((totalRevenue - prevRevenue) / prevRevenue * 100).toFixed(1)
      : totalRevenue > 0 ? 100 : 0;

    return res.status(200).json({
      totalRevenue,
      totalBookings,
      averagePerBooking: Math.round(averagePerBooking),
      compareWithPrevious: parseFloat(compareWithPrevious),
      dailyRevenue: dailyRevenueArray,
      topCourts
    });
  } catch (error) {
    console.error('Error getting revenue stats:', error);
    return res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

// Lấy danh sách giao dịch
const getRevenueTransactions = async (req, res) => {
  try {
    const ownerId = req.user._id;
    const { page = 1, limit = 20, startDate, endDate } = req.query;

    const start = startDate ? new Date(startDate) : new Date(new Date().setDate(new Date().getDate() - 30));
    let end;
    if (endDate) {
      end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
    } else {
      end = new Date();
      end.setHours(23, 59, 59, 999);
    }
    start.setHours(0, 0, 0, 0);

    const ownerCourts = await CourtGroup.find({ createdBy: ownerId });
    const courtGroupIds = ownerCourts.map(cg => cg._id);
    const courts = await Court.find({ groupId: { $in: courtGroupIds } });
    const courtIds = courts.map(c => c._id);

    const query = {
      courtId: { $in: courtIds },
      status: { $in: ['confirmed', 'completed'] },
      createdAt: { $gte: start, $lte: end }
    };
    console.log(`[Revenue] Transaction Query:`, JSON.stringify(query));

    const transactions = await Booking.find(query)
      .populate('userId', 'fullName email phoneNumber')
      .populate('courtId', 'name')
      .populate('details')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Booking.countDocuments(query);

    return res.status(200).json({
      transactions,
      currentPage: parseInt(page),
      totalPages: Math.ceil(total / limit),
      total
    });
  } catch (error) {
    console.error('Error getting revenue transactions:', error);
    return res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};


module.exports = {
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
  getRevenueTransactions,
};
