const Booking = require('../models/Booking');
const BookingDetail = require('../models/BookingDetail');
const BookingHistory = require('../models/BookingHistory');


const updateExpiredBookings = async () => {
  try {
    const now = new Date();
    
    // 1. Tìm các đơn đặt sân có trạng thái 'confirmed' và ngày đặt <= hiện tại
    const confirmedBookings = await Booking.find({ 
      status: 'confirmed',
      bookingDate: { $lte: now } 
    });

    for (const booking of confirmedBookings) {
      // Lấy chi tiết các slot của booking này
      const details = await BookingDetail.find({ 
        bookingId: booking._id,
        status: 'active'
      }).sort({ 'timeSlot.endTime': -1 }); // Lấy slot kết thúc muộn nhất

      if (details.length === 0) continue;

      const latestSlot = details[0];
      const [hour, minute] = latestSlot.timeSlot.endTime.split(':');
      
      const sessionEnd = new Date(booking.bookingDate);
      sessionEnd.setHours(parseInt(hour), parseInt(minute), 0, 0);

      // Nếu hiện tại đã quá thời gian kết thúc
      if (now > sessionEnd) {
        booking.status = 'completed';
        await booking.save();

        // Ghi lại lịch sử
        await BookingHistory.create({
          bookingId: booking._id,
          action: 'completed',
          performedBy: {
            userType: 'system'
          },
          changes: {
            previousStatus: 'confirmed',
            newStatus: 'completed'
          },
          metadata: {
            reason: 'Hết thời gian'
          },
          timestamp: new Date()
        });
        
        console.log(`[System] Booking ${booking._id} marked as completed.`);
      }
    }
    
    // 2. Xử lý các đơn 'pending' quá hạn thanh toán sau 15 phút
    const fifteenMinsAgo = new Date(now.getTime() - 15 * 60 * 1000);
    const pendingExpired = await Booking.find({
      status: 'pending',
      paymentStatus: 'pending',
      createdAt: { $lt: fifteenMinsAgo }
    });

    for (const b of pendingExpired) {
      b.status = 'cancelled';
      b.cancelReason = 'Hết thời gian chờ thanh toán (15 phút)';
      await b.save();

      // Giải phóng slot
      await BookingDetail.updateMany(
        { bookingId: b._id, status: 'active' },
        { status: 'cancelled', cancelledBy: 'system' }
      );

      await BookingHistory.create({
        bookingId: b._id,
        action: 'cancelled',
        performedBy: { userType: 'system' },
        changes: { previousStatus: 'pending', newStatus: 'cancelled' },
        reason: 'Hết hạn thanh toán',
        timestamp: new Date()
      });
      console.log(`[System] Pending booking ${b._id} cancelled due to timeout.`);
    }

  } catch (error) {
    console.error('Error in updateExpiredBookings:', error);
  }
};

module.exports = {
  updateExpiredBookings
};
