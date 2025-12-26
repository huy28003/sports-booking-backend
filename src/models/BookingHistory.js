const mongoose = require('mongoose');

const bookingHistorySchema = new mongoose.Schema({
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Booking",
    required: true,
    index: true
  },
  
  action: {
    type: String,
    enum: ["created", "confirmed", "cancelled", "completed", "modified", "payment_updated", "refunded"],
    required: true
  },
  
  performedBy: {
    userId: { 
      type: mongoose.Schema.Types.ObjectId, 
      ref: "User" 
    },
    userType: { 
      type: String, 
      enum: ["user", "owner", "admin"] 
    }
  },
  
  // Changes tracking
  changes: {
    previousStatus: String,
    newStatus: String,
    previousPaymentStatus: String,
    newPaymentStatus: String,
    previousTotalPrice: Number,
    newTotalPrice: Number
  },
  
  reason: String,
  notes: String,
  
  // Flexible metadata cho future use
  metadata: {
    type: mongoose.Schema.Types.Mixed
  },
  
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Index for querying history
bookingHistorySchema.index({ bookingId: 1, timestamp: -1 });
bookingHistorySchema.index({ 'performedBy.userId': 1 });

module.exports = mongoose.model('BookingHistory', bookingHistorySchema);
