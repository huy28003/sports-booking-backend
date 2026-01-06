const mongoose = require('mongoose');

const bookingDetailSchema = new mongoose.Schema({
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: true,
    index: true
  },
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
  slotPrice: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['active', 'cancelled'],
    default: 'active'
  },
  // Cancellation
  cancelledAt: Date,
  cancelReason: String,
  cancelledBy: {
    type: String,
    enum: ['user', 'owner', 'admin']
  },
  refundAmount: Number,
  isRefunded: {
    type: Boolean,
    default: false
  },
  refundedAt: Date
}, {
  timestamps: true
});

bookingDetailSchema.index({ bookingId: 1, 'timeSlot.startTime': 1 });
bookingDetailSchema.index({ status: 1 });

bookingDetailSchema.virtual('duration').get(function() {
  const start = this.timeSlot.startTime.split(':');
  const end = this.timeSlot.endTime.split(':');
  const startMinutes = parseInt(start[0]) * 60 + parseInt(start[1]);
  let endMinutes = parseInt(end[0]) * 60 + parseInt(end[1]);
  // qua đêm
  if (endMinutes < startMinutes) {
    endMinutes += 24 * 60; 
  }
  
  return (endMinutes - startMinutes) / 60; 
});

module.exports = mongoose.model('BookingDetail', bookingDetailSchema);
