const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema({
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Booking",
    required: true,
    index: true
  },
  
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  
  // Payment info
  amount: {
    type: Number,
    required: true
  },
  
  type: {
    type: String,
    enum: ['deposit', 'remaining', 'refund', 'full'],
    required: true
  },
  
  method: {
    type: String,
    enum: ['vnpay', 'cash', 'bank_transfer'],
    default: 'vnpay'
  },
  
  status: {
    type: String,
    enum: ['pending', 'success', 'failed', 'refunded'],
    default: 'pending',
    index: true
  },
  
  // Revenue split
  platformFee: {
    type: Number,
    default: 0
  },
  
  platformFeePercent: {
    type: Number,
    default: 10
  },
  
  ownerRevenue: {
    type: Number,
    default: 0
  },
  
  // VNPay transaction
  vnpayTransactionId: {
    type: String,
    index: true
  },
  vnpayResponseCode: String,
  vnpayBankCode: String,
  vnpaySecureHash: String,
  
  // For backward compatibility
  paymentMethod: String,
  transactionId: String,
  paidAt: Date,
  
  // Dates
  paymentDate: Date,
  refundDate: Date,
  
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Indexes for performance
paymentSchema.index({ bookingId: 1, status: 1 });
paymentSchema.index({ ownerId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("Payment", paymentSchema);

