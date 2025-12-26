const mongoose = require('mongoose');

const bookingDetailSchema = new mongoose.Schema({
  // Reference to master booking
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: true,
    index: true
  },
  
  // Time slot for this detail
  timeSlot: {
    startTime: { 
      type: String, 
      required: true 
    },
    endTime: { 
      type: String, 
      required: true 
    }
  },
  
  // Pricing for this slot
  slotPrice: {
    type: Number,
    required: true
  },
  
  // Individual slot status
  status: {
    type: String,
    enum: ['active', 'cancelled'],
    default: 'active'
  },
  
  // Cancellation info for this specific slot
  cancelledAt: Date,
  cancelReason: String,
  cancelledBy: {
    type: String,
    enum: ['user', 'owner', 'admin', 'system']
  },
  
  // Refund for this slot
  refundAmount: Number,
  
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Indexes for performance
bookingDetailSchema.index({ bookingId: 1, 'timeSlot.startTime': 1 });
bookingDetailSchema.index({ status: 1 });

// Virtual for duration calculation
bookingDetailSchema.virtual('duration').get(function() {
  const start = this.timeSlot.startTime.split(':');
  const end = this.timeSlot.endTime.split(':');
  const startMinutes = parseInt(start[0]) * 60 + parseInt(start[1]);
  const endMinutes = parseInt(end[0]) * 60 + parseInt(end[1]);
  return (endMinutes - startMinutes) / 60; // Hours
});

module.exports = mongoose.model('BookingDetail', bookingDetailSchema);
