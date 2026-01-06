const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
 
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
  
  // Booking Details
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
  cancelledAt: Date,
  
  // Additional Info
  notes: String,
  specialRequests: String,
 
  // Cancellation Info 
  cancelReason: String,
  cancelledBy: {
    type: String,
    enum: ["user", "owner", "admin"]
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
}, {
  timestamps: true,  // Auto createdAt & updatedAt
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});


bookingSchema.virtual('details', {
  ref: 'BookingDetail',
  localField: '_id',
  foreignField: 'bookingId'
});


bookingSchema.index({ userId: 1, status: 1 });
bookingSchema.index({ status: 1, paymentStatus: 1 });
bookingSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);

