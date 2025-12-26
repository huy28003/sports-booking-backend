const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  // === References ===
  userId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: "User", 
    required: true,
    index: true
  },
  courtId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Court",
    required: true,
    index: true
  },
  
  
  // === Snapshot Data - Lưu thông tin tại thời điểm đặt ===
  courtSnapshot: {
    courtName: { type: String, required: true },
    courtGroupName: String,
    address: String,
    phoneNumber: String,
    capacity: String,
    sportType: String
  },
  
  userSnapshot: {
    fullName: { type: String, required: true },
    email: String,
    phoneNumber: String
  },
  
  // === Booking Details ===
  bookingDate: { 
    type: Date, 
    required: true,
    index: true
  },  totalHours: {
    type: Number,
    required: true,
    default: 1
  },
  
  
  totalPrice: { 
    type: Number, 
    required: true 
  },
  deposit: {
    type: Number,
    default: 0
  },
  
  //  Status 
  status: {
    type: String,
    enum: ["pending", "confirmed", "cancelled", "completed", "no-show"],
    default: "pending",
    index: true
  },
  
  paymentStatus: {
    type: String,
    enum: ["pending", "paid", "failed", "refunded", "partial"],
    default: "pending"
  },
  
  // Timestamps
  confirmedAt: Date,
  cancelledAt: Date,
  completedAt: Date,
  
  // Additional Info
  notes: String,
  specialRequests: String,
  numberOfPlayers: Number,
  
  // Cancellation Info 
  cancelReason: String,
  cancelledBy: {
    type: String,
    enum: ["user", "owner", "admin", "system"]
  },
  refundAmount: Number,
  
  // Payment Tracking (VNPay)
  depositPaid: {
    type: Boolean,
    default: false
  },
  depositPaidAt: Date,
  remainingAmount: Number,
  remainingPaid: {
    type: Boolean,
    default: false
  },
  remainingPaidAt: Date,
  vnpayTransactionId: String,
  vnpayResponseCode: String,
  
  // Owner Actions 
  confirmedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User"
  },
  ownerNotes: String
  
}, {
  timestamps: true,  // Auto createdAt & updatedAt
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for populating details 
bookingSchema.virtual('details', {
  ref: 'BookingDetail',
  localField: '_id',
  foreignField: 'bookingId'
});

// đánh index
bookingSchema.index({ userId: 1, status: 1 });
bookingSchema.index({ status: 1, paymentStatus: 1 });
bookingSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
