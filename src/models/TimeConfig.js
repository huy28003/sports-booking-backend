const mongoose = require('mongoose');

const timeConfigSchema = new mongoose.Schema({
  courtGroupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CourtGroup',
    required: true,
    index: true
  },

  timeRange: {
    start: {
      type: String, 
      required: true,
      match: /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/
    },
    end: {
      type: String, 
      required: true,
      match: /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/
    }
  },

  daysOfWeek: {
    type: [Number],
    default: [0, 1, 2, 3, 4, 5, 6],
    validate: {
      validator: function(days) {
        return days.every(d => d >= 0 && d <= 6);
      },
      message: 'Days must be between 0-6'
    }
  },

  sportType: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sport',
    required: true,
  },

  configuration: {
    type: {
      type: String,
      default: 'Custom'
    },
    description: {
      type: String,
      default: ''
    }
  },

  isActive: {
    type: Boolean,
    default: true
  },

  courtIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Court'
  }],

  pricePerHour: {
    type: Number,
    required: true,
    default: 0
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
}, {
    timestamps: true,
  });

timeConfigSchema.index({ courtGroupId: 1, isActive: 1 });
timeConfigSchema.index({ courtIds: 1 }); 
timeConfigSchema.index({ courtGroupId: 1, 'timeRange.start': 1, 'timeRange.end': 1 });
module.exports = mongoose.model('TimeConfig', timeConfigSchema);
