const mongoose = require('mongoose');

const courtSchema = new mongoose.Schema({
  groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'CourtGroup', required: true },
  
  // Hierarchy fields
  parentCourtId: { type: mongoose.Schema.Types.ObjectId, ref: 'Court', default: null },
  childCourtIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Court' }],
  
  name: { type: String, required: true },
  
  // Capacity (cho bóng đá: 5, 7, 11 người; cầu lông: Đơn, Đôi)
  capacity: { 
    type: String,
    required: false 
  },
  
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Court', courtSchema);
