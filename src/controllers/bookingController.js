const Booking = require('../models/Booking');
const BookingDetail = require('../models/BookingDetail');
const Court = require('../models/Court');
const User = require('../models/User');
const BookingHistory = require('../models/BookingHistory');
const TimeConfig = require('../models/TimeConfig');
const { updateExpiredBookings } = require('../services/bookingService');

const createBooking = async (req, res) => {
  try {
    const { userId, courtId, date, timeSlots, notes, specialRequests } = req.body;

    const slots = timeSlots || (req.body.timeSlot ? [req.body.timeSlot] : []);

    if (!userId || !courtId || !date || !slots || slots.length === 0) {
      return res.status(400).json({ message: 'Thiếu thông tin đặt sân' });
    }

    // Validate slots
    if (slots.some(slot => !slot.startTime || !slot.endTime)) {
      return res.status(400).json({ message: 'Thông tin khung giờ không đầy đủ' });
    }

    // Kiểm tra sân có tồn tại và đang hoạt động
    const court = await Court.findById(courtId).populate('groupId');
    
    if (!court) {
      return res.status(404).json({ message: 'Sân không tồn tại' });
    }

    // Kiểm tra trạng thái của cụm sân (CourtGroup)
    if (court.groupId.status !== 'approved') {
      return res.status(400).json({ message: 'Sân này chưa được duyệt hoặc đã bị từ chối hoạt động.' });
    }

    // Lấy thông tin user
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User không tồn tại' });
    }

    // Kiểm tra không cho đặt lịch đã qua (check slot đầu tiên)
    const bookingDate = new Date(date);
    const firstSlot = slots[0];
    const [startHour, startMinute] = firstSlot.startTime.split(':');
    const bookingStartDateTime = new Date(bookingDate);
    // set giờ phút giây của slot booking
    bookingStartDateTime.setHours(parseInt(startHour), parseInt(startMinute), 0, 0);
    const now = new Date();
    
    if (bookingStartDateTime <= now) {
      return res.status(400).json({ message: 'Không thể đặt lịch cho thời gian đã qua' });
    }

    // 1. Xác định các sân liên quan
    const relatedCourtIds = [courtId];
    
    // Tìm Cha (ngược lên trên)
    let currentParentId = court.parentCourtId;
    while (currentParentId) {
      relatedCourtIds.push(currentParentId.toString());
      const parent = await Court.findById(currentParentId);
      currentParentId = parent ? parent.parentCourtId : null;
    }

    // hàm Tìm Con (xuôi xuống dưới)
    const findChildrenIds = async (childIds) => {
      let ids = [...childIds];
      for (const id of childIds) {
        const child = await Court.findById(id);
        if (child && child.childCourtIds && child.childCourtIds.length > 0) {
          const grandChildren = await findChildrenIds(child.childCourtIds);
          ids = [...ids, ...grandChildren];
        }
      }
      return ids;
    };
    // push con vào relatedCourtIds
    if (court.childCourtIds && court.childCourtIds.length > 0) {
      const childrenIds = await findChildrenIds(court.childCourtIds);
      childrenIds.forEach(id => {
        if (!relatedCourtIds.includes(id.toString())) {
          relatedCourtIds.push(id.toString());
        }
      });
    }

    // hủy đặt quá 15 phút
    await updateExpiredBookings();

    // 2. Kiểm tra xung đột cho TẤT CẢ các slot và TẤT CẢ các sân liên quan
    const dStart = new Date(date);
    dStart.setHours(0, 0, 0, 0);
    const dEnd = new Date(date);
    dEnd.setHours(23, 59, 59, 999);

    const existingBookings = await Booking.find({
      courtId: { $in: relatedCourtIds },
      bookingDate: {
        $gte: dStart,
        $lt: dEnd
      },
      status: { $in: ['confirmed', 'completed', 'pending'] },
      paymentStatus: { $ne: 'failed' }
    });

    const bookingIds = existingBookings.map(b => b._id);
    // duyệt xem slot còn trống k
    for (const slot of slots) {
      const conflict = await BookingDetail.findOne({
        bookingId: { $in: bookingIds },
        'timeSlot.startTime': slot.startTime,
        status: 'active'
      });

      if (conflict) {
        return res.status(409).json({ 
          message: `Khung giờ ${slot.startTime}-${slot.endTime} đã bị trùng lịch  ` 
        });
      }
    }

    // 3. Tính toán giá linh hoạt và lấy môn thể thao từ Config
    let totalPrice = 0;
    let finalSportType = 'Khác';
    const day = bookingDate.getDay();

    for (const slot of slots) {
      // Tìm config phù hợp cho slot này
      const config = await TimeConfig.findOne({
        courtIds: courtId,
        daysOfWeek: day,
        'timeRange.start': { $lte: slot.startTime },
        'timeRange.end': { $gte: slot.endTime },
        isActive: true
      }).populate('sportType');

      if (!config) {
        return res.status(400).json({ 
          message: `Khung giờ ${slot.startTime}-${slot.endTime} không có cấu hình giá hợp lệ cho sân này` 
        });
      }

      slot.calculatedPrice = config.pricePerHour; // Lưu lại giá để dùng bên dưới
      totalPrice += config.pricePerHour;
      finalSportType = config.sportType?.name || 'Khác'; // Gán môn thể thao từ config đầu tiên
    }

    // Tạo booking master
    const newBooking = await Booking.create({
      userId,
      courtId,
      
      // Snapshot data
      courtSnapshot: {
        courtId: court._id,
        courtName: court.name,
        courtGroupName: court.groupId.name,
        address: court.groupId.address,
        phoneNumber: court.groupId.phoneNumber,
        capacity: court.capacity,
        sportType: finalSportType || court.groupId?.type?.[0]?.name || 'Khác'
      },
      
      userSnapshot: {
        fullName: user.fullName,
        email: user.email,
        phoneNumber: user.phoneNumber
      },
      
      // Date and hours
      bookingDate: new Date(date),
      totalHours: slots.length,
      
      // Pricing
      totalPrice,
      deposit: 0,
      
      // Additional info
      notes: notes || '',
      specialRequests: specialRequests || '',
      
      // Status
      paymentStatus: 'pending',
      status: 'pending'
    });

    // Tạo BookingDetails cho từng slot
    const detailsData = slots.map(slot => ({
      bookingId: newBooking._id,
      timeSlot: {
        startTime: slot.startTime,
        endTime: slot.endTime
      },
      slotPrice: slot.calculatedPrice || 0,
      status: 'active'
    }));

    const createdDetails = await BookingDetail.insertMany(detailsData);


    // Create history entry
    await BookingHistory.create({
      bookingId: newBooking._id,
      action: 'created',
      performedBy: {
        userId: userId,
        userType: 'user'
      },
      changes: {
        newStatus: 'pending',
        newPaymentStatus: 'pending'
      },
      metadata: {
        totalSlots: slots.length,
        timeSlots: slots.map(s => `${s.startTime}-${s.endTime}`).join(', ')
      },
      timestamp: new Date()
    });

    // Return with details populated
    const bookingWithDetails = await Booking.findById(newBooking._id).populate('details');

    return res.status(201).json({ 
      message: `Đặt ${slots.length} khung giờ thành công`, 
      booking: bookingWithDetails,
      details: createdDetails
    });
  } catch (error) {
    console.error('Lỗi đặt sân:', error);
    res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};



// Lấy lịch sử đặt sân của người dùng
const getBookingsByUser = async (req, res) => {
  try {
    const { userId } = req.params;

    updateExpiredBookings();

    const bookings = await Booking.find({ userId })
      .sort({ createdAt: -1 })
      .populate('details')  // Populate details
      .populate({
        path: 'courtId',
        populate: { path: 'groupId' }
      });

    // Format with details
    const formatted = bookings.map(b => ({
      _id: b._id,
      bookingDate: b.bookingDate,
      totalHours: b.totalHours,
      totalPrice: b.totalPrice,
      status: b.status,
      paymentStatus: b.paymentStatus,
      
      // Court info from snapshot (safe even if court deleted)
      courtName: b.courtSnapshot?.courtName || b.courtId?.name || 'N/A',
      courtGroupName: b.courtSnapshot?.courtGroupName || b.courtId?.groupId?.name || 'N/A',
      address: b.courtSnapshot?.address || `${b.courtId?.groupId?.address || ''}, ${b.courtId?.groupId?.district || ''}`,
      capacity: b.courtSnapshot?.capacity || b.courtId?.capacity || '',
      
      // Time slots
      details: (b.details || []).map(d => ({
        _id: d._id,
        timeSlot: d.timeSlot,
        slotPrice: d.slotPrice,
        status: d.status,
        isRefunded: d.isRefunded || false,
        refundedAt: d.refundedAt
      })),
      
      // Additional info
      notes: b.notes,
      refundAmount: b.refundAmount,
      
      createdAt: b.createdAt
    }));

    res.status(200).json(formatted);
  } catch (error) {
    console.error('Lỗi khi lấy lịch của user:', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
};


// Cập nhật booking (chỉ cho phép thay đổi ngày và khung giờ)
const updateBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId, date, timeSlot } = req.body;

    if (!userId || !date || !timeSlot?.startTime || !timeSlot?.endTime) {
      return res.status(400).json({ message: 'Thiếu thông tin cập nhật' });
    }

    // Tìm booking hiện tại
    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy lịch đặt' });
    }

    // Kiểm tra quyền sở hữu
    if (booking.userId.toString() !== userId) {
      return res.status(403).json({ message: 'Bạn không có quyền sửa lịch đặt này' });
    }

    // Không cho phép sửa lịch đã hủy
    if (booking.status === 'cancelled') {
      return res.status(400).json({ message: 'Không thể sửa lịch đã hủy' });
    }

    // Không cho phép sửa lịch đã qua
    const bookingEndDate = new Date(booking.date);
    const [endHour, endMinute] = booking.timeSlot.endTime.split(':');
    bookingEndDate.setHours(parseInt(endHour), parseInt(endMinute), 0, 0);
    const now = new Date();
    
    if (bookingEndDate <= now) {
      return res.status(400).json({ message: 'Không thể sửa lịch đã qua' });
    }

    // Kiểm tra lịch mới không được là thời gian đã qua
    const newBookingStartDate = new Date(date);
    const [newStartHour, newStartMinute] = timeSlot.startTime.split(':');
    newBookingStartDate.setHours(parseInt(newStartHour), parseInt(newStartMinute), 0, 0);
    
    if (newBookingStartDate <= now) {
      return res.status(400).json({ message: 'Không thể đặt lịch cho thời gian đã qua' });
    }

    // Kiểm tra trùng giờ nếu thay đổi ngày hoặc giờ
    const conflict = await Booking.findOne({
      _id: { $ne: id }, // Loại trừ booking hiện tại
      courtId: booking.courtId,
      date,
      'timeSlot.startTime': timeSlot.startTime,
      status: { $ne: 'cancelled' }
    });

    if (conflict) {
      return res.status(409).json({ message: 'Khung giờ này đã có người đặt' });
    }

    // Cập nhật booking
    booking.date = date;
    booking.timeSlot = timeSlot;
    await booking.save();

    return res.status(200).json({ message: 'Cập nhật lịch đặt thành công', booking });
  } catch (error) {
    console.error('Lỗi cập nhật booking:', error);
    res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

// Hủy booking
const cancelBooking = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ message: 'Thiếu thông tin người dùng' });
    }

    // Tìm booking
    const booking = await Booking.findById(id);
    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy lịch đặt' });
    }

    // Kiểm tra quyền sở hữu
    if (booking.userId.toString() !== userId) {
      return res.status(403).json({ message: 'Bạn không có quyền hủy lịch đặt này' });
    }

    // Không cho phép hủy lịch đã hủy
    if (booking.status === 'cancelled') {
      return res.status(400).json({ message: 'Lịch đặt này đã được hủy' });
    }

    // Không cho phép hủy lịch đã qua - check first slot
    const firstDetail = await BookingDetail.findOne({ bookingId: booking._id }).sort({ 'timeSlot.startTime': 1 });
    if (firstDetail) {
      const bookingDateTime = new Date(booking.bookingDate);
      const [hour, minute] = firstDetail.timeSlot.endTime.split(':');
      bookingDateTime.setHours(parseInt(hour), parseInt(minute), 0, 0);
      
      if (bookingDateTime <= new Date()) {
        return res.status(400).json({ message: 'Không thể hủy lịch đã qua' });
      }
    }

    // Update all active BookingDetails
    const activeDetails = await BookingDetail.find({
      bookingId: id,
      status: 'active'
    });

    await BookingDetail.updateMany(
      { bookingId: id, status: 'active' },
      {
        status: 'cancelled',
        cancelledAt: new Date(),
        cancelledBy: 'user'
      }
    );

    // Calculate refund only if already paid
    const isPaid = booking.paymentStatus === 'paid' || booking.depositPaid;
    const refund = isPaid ? activeDetails.reduce((sum, d) => sum + d.slotPrice, 0) : 0;

    // Cập nhật trạng thái booking
    booking.status = 'cancelled';
    booking.cancelledAt = new Date();
    booking.cancelledBy = 'user';
    booking.refundAmount = refund;
    // FIX: Set total price to 0 on cancellation as requested
    booking.totalPrice = 0;
    await booking.save();

    // Create history
    await BookingHistory.create({
      bookingId: id,
      action: 'cancelled',
      performedBy: {
        userId: userId,
        userType: 'user'
      },
      changes: {
        previousStatus: 'confirmed',
        newStatus: 'cancelled'
      },
      reason: 'User cancelled booking',
      metadata: {
        refundAmount: refund,
        cancelledSlots: activeDetails.length
      },
      timestamp: new Date()
    });

    return res.status(200).json({ 
      message: 'Hủy lịch đặt thành công', 
      booking,
      refundAmount: refund
    });
  } catch (error) {
    console.error('Lỗi hủy booking:', error);
    res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

// NEW: Cancel single slot (partial cancellation)
const cancelSlot = async (req, res) => {
  try {
    const { bookingId, detailId } = req.params;
    const { userId } = req.body;

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ message: 'Không tìm thấy booking' });
    }

    // Check ownership
    if (booking.userId.toString() !== userId) {
      return res.status(403).json({ message: 'Bạn không có quyền' });
    }

    const detail = await BookingDetail.findById(detailId);
    if (!detail || detail.bookingId.toString() !== bookingId) {
      return res.status(404).json({ message: 'Không tìm thấy slot' });
    }

    if (detail.status === 'cancelled') {
      return res.status(400).json({ message: 'Slot đã bị hủy' });
    }

    // Cancel this slot
    detail.status = 'cancelled';
    detail.cancelledAt = new Date();
    detail.cancelledBy = 'user';
    detail.refundAmount = detail.slotPrice;
    await detail.save();

    // Recalculate booking totals
    const activeDetails = await BookingDetail.find({
      bookingId,
      status: 'active'
    });

    booking.totalHours = activeDetails.length;
    booking.totalPrice = activeDetails.reduce((sum, d) => sum + d.slotPrice, 0);
    booking.refundAmount = (booking.refundAmount || 0) + detail.slotPrice;

    // If no active slots left, cancel entire booking
    if (activeDetails.length === 0) {
      booking.status = 'cancelled';
      booking.cancelledAt = new Date();
      booking.totalPrice = 0; // FIX: Set price to 0 if all slots are cancelled
    }

    await booking.save();

    // Create history
    await BookingHistory.create({
      bookingId,
      action: 'modified',
      performedBy: {
        userId,
        userType: 'user'
      },
      reason: 'Cancelled single slot',
      metadata: {
        cancelledSlot: `${detail.timeSlot.startTime}-${detail.timeSlot.endTime}`,
        refundAmount: detail.slotPrice,
        remainingSlots: activeDetails.length
      },
      timestamp: new Date()
    });

    res.status(200).json({
      message: 'Hủy khung giờ thành công',
      detail,
      booking,
      refundAmount: detail.slotPrice
    });
  } catch (error) {
    console.error('Error cancelling slot:', error);
    res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

// NEW: Get booking details
const getBookingDetails = async (req, res) => {
  try {
    const { bookingId } = req.params;

    const details = await BookingDetail.find({ bookingId }).sort({ 'timeSlot.startTime': 1 });

    res.status(200).json(details);
  } catch (error) {
    console.error('Error getting booking details:', error);
    res.status(500).json({ message: 'Lỗi server' });
  }
};

// NEW: Get available time slots (respects TimeConfig)
const getAvailableTimeSlots = async (req, res) => {
  try {
    const { courtId, date } = req.query;

    if (!courtId || !date) {
      return res.status(400).json({ message: 'Thiếu courtId hoặc date' });
    }

    // Tự động giải phóng các đơn giữ chỗ đã hết hạn 5 phút trước khi kiểm tra
    await updateExpiredBookings();

    // 1. Xác định các sân liên quan (Hierarchy) để kiểm tra xung đột
    const court = await Court.findById(courtId).populate('groupId');
    if (!court) return res.status(404).json({ message: 'Không tìm thấy sân' });

    const relatedCourtIds = [courtId];
    // Tìm Cha
    if (court.parentCourtId) relatedCourtIds.push(court.parentCourtId);
    // Tìm Con
    if (court.childCourtIds && court.childCourtIds.length > 0) {
      relatedCourtIds.push(...court.childCourtIds);
    }

    // 2. Tìm tất cả các Booking hiện có của các sân liên quan trong ngày này
    const dateOnly = new Date(date);
    const dateStart = new Date(dateOnly.setHours(0,0,0,0));
    const dateEnd = new Date(dateOnly.setHours(23,59,59,999));

    const bookedDetails = await BookingDetail.find({
      status: 'active'
    }).populate({
      path: 'bookingId',
      match: {
        courtId: { $in: relatedCourtIds },
        bookingDate: { $gte: dateStart, $lte: dateEnd },
        status: { $ne: 'cancelled' }
      }
    });

    const bookedStartTimeMap = new Set(
      bookedDetails
        .filter(d => d.bookingId)
        .map(d => d.timeSlot.startTime)
    );

    // 3. Lấy khung giờ hoạt động từ Group
    const { openTime = '06:00', closeTime = '22:00' } = court.groupId;
    const [startHour] = openTime.split(':').map(Number);
    const [endHour] = closeTime.split(':').map(Number);

    // 4. Tìm các TimeConfigs áp dụng cho sân này trong ngày này
    const dayOfWeek = new Date(date).getDay();
    const configs = await TimeConfig.find({
      courtIds: courtId,
      daysOfWeek: dayOfWeek,
      isActive: true
    });

    // 5. Tạo danh sách slot
    const allSlots = [];
    for (let hour = startHour; hour < endHour; hour++) {
      const startTime = `${hour.toString().padStart(2, '0')}:00`;
      const endTime = `${(hour + 1).toString().padStart(2, '0')}:00`;

      if (!bookedStartTimeMap.has(startTime)) {
        // Tìm config phù hợp nhất cho slot này
        const matchingConfig = configs.find(c => 
          c.timeRange.start <= startTime && c.timeRange.end >= endTime
        );

        allSlots.push({
          startTime,
          endTime,
          price: matchingConfig ? matchingConfig.pricePerHour : 0,
          sportType: matchingConfig ? matchingConfig.sportType : (court.groupId.type?.[0] || 'Khác')
        });
      }
    }

    res.status(200).json(allSlots);
  } catch (error) {
    console.error('Error getting available slots:', error);
    res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

module.exports = { 
  createBooking, 
  getBookingsByUser, 
  updateBooking, 
  cancelBooking,
  cancelSlot,
  getBookingDetails,
  getAvailableTimeSlots
};
