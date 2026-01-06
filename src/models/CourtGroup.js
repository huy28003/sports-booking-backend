const mongoose = require('mongoose');

const courtGroupSchema = new mongoose.Schema({
  name: { type: String, required: true },
  
  address: { type: String, required: true },
  district: String,
  province: String,
  phoneNumber: { type: String },
  images: [{ type: String }],
  openTime: { type: String },
  closeTime: { type: String },
  description: String,
  
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  status: { 
    type: String, 
    enum: ['pending', 'approved', 'rejected'], 
    default: 'pending' 
  }
}, {
  timestamps: true
});
courtGroupSchema.virtual('availableSports', {
  ref: 'TimeConfig',
  localField: '_id',
  foreignField: 'courtGroupId',
  justOne: false
});

module.exports = mongoose.model('CourtGroup', courtGroupSchema);
