const Payment = require('../models/Payment');
const Booking = require('../models/Booking');
const BookingDetail = require('../models/BookingDetail');
const Court = require('../models/Court');
const CourtGroup = require('../models/CourtGroup');
const vnpayService = require('../services/vnpayService');

// Tạo payment URL
exports.createPaymentUrl = async (req, res) => {
  try {
    const { bookingId } = req.body;
    
    const ipAddr = req.headers['x-forwarded-for'] || 
    req.connection.remoteAddress || 
    req.socket.remoteAddress || '127.0.0.1';
    
    // Get booking with court and group info
    const booking = await Booking.findById(bookingId)
      .populate({
        path: 'courtId',
        populate: {
          path: 'groupId'
        }
      });
    
    if (!booking) {
      console.error(' [VNPay Error] Booking not found:', bookingId);
      return res.status(404).json({ message: 'Không tìm thấy đơn hàng' });
    }
    
    console.log(' [VNPay Info] Booking data:', {
      id: booking._id,
      hasCourt: !!booking.courtId,
      hasGroup: !!booking.courtId?.groupId,
    });
    
    // Check if courtId and groupId populated
    if (!booking.courtId || !booking.courtId.groupId) {
      console.error(' [VNPay Error] Court or GroupId not populated. Check if refs are valid.');
      return res.status(500).json({ 
        message: 'Lỗi: Thông tin sân hoặc cụm sân không hợp lệ. Vui lòng liên hệ Admin.',
        debug: {
          courtId: booking.courtId ? 'exists' : 'null',
          groupId: booking.courtId?.groupId ? 'exists' : 'null'
        }
      });
    }
    
    // Get owner ID from groupId.createdBy
    const ownerId = booking.courtId.groupId.createdBy;
    
    if (!ownerId) {
      console.error(' [VNPay Error] Owner (createdBy) not found in CourtGroup:', booking.courtId.groupId._id);
      return res.status(500).json({ message: 'Lỗi: Đơn hàng này không có chủ sở hữu hợp lệ.' });
    }
    
    console.log(' Owner ID:', ownerId);
    
    // Calculate total payment (100% instead of 30% deposit)
    const totalAmount = booking.totalPrice;
    console.log(' Total payment amount:', totalAmount);
    
    // Calculate platform fee (10% of total)
    const platformFeePercent = 10;
    const platformFee = Math.round(totalAmount * platformFeePercent / 100);
    const ownerRevenue = totalAmount - platformFee;
    
    // FIX: Rút ngắn orderId xuống dưới 24 ký tự để đảm bảo VNPay Sandbox nhận ổn định
    // bookingId thường dài 24 ký tự, ta chỉ lấy phần cuối và kết hợp timestamp rút gọn
    const shortBookingId = String(bookingId).slice(-6);
    const shortTimestamp = Date.now().toString().slice(-10);
    const orderId = `${shortBookingId}${shortTimestamp}`;
    
    // FIX: Remove Vietnamese chars from orderInfo (VNPay doesn't accept them)
    // Safety check for bookingId format
    const orderInfo = `PayBooking${shortBookingId}`;
    
    console.log(' [VNPay] Creating URL for Order:', orderId);
    
    // TEST MODE - Mock payment for demo
    if (process.env.PAYMENT_TEST_MODE === 'true') {
      console.log(' TEST MODE: Skipping VNPay, simulating payment...');
      
      // Create payment record
      const payment = await Payment.create({
        bookingId,
        userId: booking.userId,
        ownerId,
        amount: totalAmount,
        type: 'full', 
        method: 'vnpay',
        status: 'success', // ← Mock success
        platformFee,
        platformFeePercent,
        ownerRevenue,
        vnpayTransactionId: orderId,
        vnpayResponseCode: '00',
        paymentDate: new Date()
      });
      
      // Update booking
      booking.deposit = totalAmount;
      booking.depositPaid = true;
      booking.depositPaidAt = new Date();
      booking.remainingPaid = true; // Fully paid
      booking.remainingPaidAt = new Date();
      booking.vnpayTransactionId = orderId;
      booking.paymentStatus = 'paid';
      booking.status = 'confirmed';
      booking.remainingAmount = 0;
      await booking.save();
      
      console.log(' TEST MODE: Payment mocked successfully');
      
      // Return mock success URL (redirect to success page directly)
      const mockSuccessUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/payment/success?bookingId=${bookingId}&test=true`;
      return res.json({ paymentUrl: mockSuccessUrl });
    }
    
    // Create payment URL
    const paymentUrl = vnpayService.createPaymentUrl(
      orderId,
      totalAmount,
      orderInfo,
      ipAddr
    );
    
    console.log(' [VNPay Success] URL Created:', paymentUrl);
    
    // Create payment record
    await Payment.create({
      bookingId,
      userId: booking.userId,
      ownerId,
      amount: totalAmount,
      type: 'full',
      method: 'vnpay',
      vnpayTransactionId: orderId,
      status: 'pending',
      platformFee,
      platformFeePercent,
      ownerRevenue
    });
    
    console.log(' Payment record created');
    
    console.log(' [VNPay Info] Sending payment URL to frontend:', paymentUrl);
    res.json({ paymentUrl });
  } catch (error) {
    console.error(' Create payment URL error:', error);
    console.error('Stack:', error.stack);
    res.status(500).json({ 
      message: 'Lỗi tạo thanh toán', 
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

// VNPay callback
exports.vnpayReturn = async (req, res) => {
  try {
    const vnpParams = req.query;
    const secureHash = vnpParams['vnp_SecureHash'];
    console.log('VNPay callback params:', vnpParams);
    
    const isValid = vnpayService.verifyReturnUrl(vnpParams);
    if (!isValid) {
      console.error('Invalid signature at vnpayReturn');
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3000'}/payment/failed?reason=invalid_hash`);
    }
    
    const orderId = vnpParams.vnp_TxnRef;
    const responseCode = vnpParams.vnp_ResponseCode;
    const bookingId = orderId.split('_')[1];
    
    if (responseCode === '00') {
      // Payment success - Update status if not already updated by IPN
      const booking = await Booking.findById(bookingId);
      if (booking && booking.paymentStatus === 'pending') {
        const transactionId = vnpParams.vnp_TransactionNo || orderId;
        
        // Update Booking
        booking.deposit = booking.totalPrice;
        booking.depositPaid = true;
        booking.depositPaidAt = new Date();
        booking.remainingPaid = true;
        booking.remainingPaidAt = new Date();
        booking.vnpayTransactionId = transactionId;
        booking.paymentStatus = 'paid';
        booking.status = 'confirmed';
        booking.remainingAmount = 0;
        await booking.save();
        
        // Update Payment Record
        await Payment.updateOne(
          { vnpayTransactionId: orderId },
          {
            status: 'success',
            vnpayResponseCode: responseCode,
            vnpayBankCode: vnpParams.vnp_BankCode,
            vnpaySecureHash: secureHash,
            paymentDate: new Date(),
            paidAt: new Date()
          }
        );
        console.log('Return: Payment success updated for booking:', bookingId);
      }
      
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3000'}/payment/success?bookingId=${bookingId}`);
    } else {
      // Payment failed
      await Payment.updateOne(
        { vnpayTransactionId: orderId },
        { 
          status: 'failed', 
          vnpayResponseCode: responseCode 
        }
      );
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3000'}/payment/failed?code=${responseCode}&bookingId=${bookingId}`);
    }
  } catch (error) {
    console.error('VNPay return error:', error);
    res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3000'}/payment/failed?reason=server_error`);
  }
};

// VNPay IPN (Instant Payment Notification)
exports.vnpayIpn = async (req, res) => {
  try {
    let vnpParams = req.query;
    const secureHash = vnpParams['vnp_SecureHash'];
    
    const orderId = vnpParams.vnp_TxnRef;
    const responseCode = vnpParams.vnp_ResponseCode;
    const bookingId = orderId.split('_')[1];
    
    // 1. Verify Signature
    const isValid = vnpayService.verifyReturnUrl(vnpParams);
    if (!isValid) {
      return res.status(200).json({ RspCode: '97', Message: 'Invalid signature' });
    }
    
    // 2. Check Order Existence
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(200).json({ RspCode: '01', Message: 'Order not found' });
    }
    
    // 3. Check Amount (optional but recommended)
    // vnp_Amount is in cents (amount * 100)
    const vnpAmount = parseInt(vnpParams.vnp_Amount) / 100;
    if (booking.totalPrice !== vnpAmount) {
      return res.status(200).json({ RspCode: '04', Message: 'Invalid amount' });
    }
    
    // 4. Check Order Status
    // If order already paid or processed
    if (booking.paymentStatus !== 'pending') {
      return res.status(200).json({ RspCode: '02', Message: 'Order already confirmed' });
    }
    
    // 5. Update Status based on Response Code
    if (responseCode === '00') {
      // Success
      const transactionId = vnpParams.vnp_TransactionNo || orderId;
      
      // Update Booking
      booking.deposit = booking.totalPrice;
      booking.depositPaid = true;
      booking.depositPaidAt = new Date();
      booking.remainingPaid = true;
      booking.remainingPaidAt = new Date();
      booking.vnpayTransactionId = transactionId;
      booking.paymentStatus = 'paid';
      booking.status = 'confirmed';
      booking.remainingAmount = 0;
      await booking.save();
      
      // Update Payment Record
      await Payment.updateOne(
        { vnpayTransactionId: orderId },
        {
          status: 'success',
          vnpayResponseCode: responseCode,
          vnpayBankCode: vnpParams.vnp_BankCode,
          vnpaySecureHash: secureHash,
          paymentDate: new Date(),
          paidAt: new Date()
        }
      );
      
      console.log('IPN: Payment success updated for booking:', bookingId);
    } else {
      // Failed
      // Update Payment Record
      await Payment.updateOne(
        { vnpayTransactionId: orderId },
        { 
          status: 'failed', 
          vnpayResponseCode: responseCode 
        }
      );
      
      // We keep booking as pending/cancelled depending on policy
      // Usually, if payment failed, we just leave it so user can try again
      console.log('IPN: Payment failed for booking:', bookingId, 'Code:', responseCode);
    }
    
    // Return success to VNPay
    res.status(200).json({ RspCode: '00', Message: 'Success' });
    
  } catch (error) {
    console.error('VNPay IPN error:', error);
    res.status(200).json({ RspCode: '99', Message: 'Unknown error' });
  }
};

// Get payment status
exports.getPaymentStatus = async (req, res) => {
  try {
    const { bookingId } = req.params;
    
    const payment = await Payment.findOne({ bookingId })
      .sort({ createdAt: -1 })
      .populate('bookingId')
      .populate('userId', 'fullName email phoneNumber')
      .populate('ownerId', 'fullName email');
    
    if (!payment) {
      return res.status(404).json({ message: 'Không tìm thấy thanh toán' });
    }
    
    res.json(payment);
  } catch (error) {
    console.error('Get payment status error:', error);
    res.status(500).json({ message: 'Lỗi lấy trạng thái thanh toán' });
  }
};
