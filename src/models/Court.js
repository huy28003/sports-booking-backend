const mongoose = require('mongoose');

const courtSchema = new mongoose.Schema({
  groupId: { type: mongoose.Schema.Types.ObjectId, ref: 'CourtGroup', required: true },
  
  parentCourtId: { type: mongoose.Schema.Types.ObjectId, ref: 'Court', default: null },
  childCourtIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Court' }],
  name: { type: String, required: true },
  capacity: { 
    type: String,
    required: false 
  },  
  isActive: { type: Boolean, default: true }
}, {
  timestamps: true
});

module.exports = mongoose.model('Court', courtSchema);
