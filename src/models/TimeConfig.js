const mongoose = require('mongoose');

const timeConfigSchema = new mongoose.Schema({
  // Reference to CourtGroup
  courtGroupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CourtGroup',
    required: true,
    index: true
  },

  // Time range this config applies to
  timeRange: {
    start: {
      type: String, // Format: "HH:mm" e.g., "06:00"
      required: true,
      match: /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/
    },
    end: {
      type: String, // Format: "HH:mm" e.g., "12:00"
      required: true,
      match: /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/
    }
  },

  // Days of week this config applies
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

  // Sport type for this time range
  sportType: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Sport',
    required: true,
  },

  // Configuration details
  configuration: {
    type: {
      type: String,
      enum: ['1x11', '2x7', '4x5', 'custom'],
      default: 'custom'
    },
    description: {
      type: String,
      default: ''
    }
  },

  // Metadata
  isActive: {
    type: Boolean,
    default: true
  },

  // NEW: Which courts this config applies to
  courtIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Court'
  }],

  // NEW: Price for this specific config
  pricePerHour: {
    type: Number,
    required: true,
    default: 0
  },

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  createdAt: {
    type: Date,
    default: Date.now
  },

  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Index for efficient queries
timeConfigSchema.index({ courtGroupId: 1, isActive: 1 });
timeConfigSchema.index({ courtIds: 1 }); // NEW
timeConfigSchema.index({ courtGroupId: 1, 'timeRange.start': 1, 'timeRange.end': 1 });

// Update updatedAt on save
timeConfigSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

const TimeConfig = mongoose.model('TimeConfig', timeConfigSchema);

module.exports = TimeConfig;
