const TimeConfig = require('../models/TimeConfig');
const CourtGroup = require('../models/CourtGroup');
const Court = require('../models/Court');

// === GET ALL TimeConfigs for a CourtGroup ===
const getTimeConfigs = async (req, res) => {
  try {
    const { courtGroupId } = req.params;
    
    const timeConfigs = await TimeConfig.find({ 
      courtGroupId,
      isActive: true
    })
    .populate('courtIds', 'name capacity parentCourtId')
    .populate('sportType', 'name')
    .sort({ 'timeRange.start': 1 });

    return res.status(200).json(timeConfigs);
  } catch (error) {
    console.error('Error getting time configs:', error);
    return res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

// === GET ONE TimeConfig ===
const getTimeConfigById = async (req, res) => {
  try {
    const { id } = req.params;
    
    const timeConfig = await TimeConfig.findById(id)
      .populate('courtGroupId', 'name address')
      .populate('sportType', 'name')
      .populate('courtIds', 'name capacity parentCourtId');

    if (!timeConfig) {
      return res.status(404).json({ message: 'Không tìm thấy cấu hình thời gian' });
    }

    return res.status(200).json(timeConfig);
  } catch (error) {
    console.error('Error getting time config:', error);
    return res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

// CREATE TimeConfig
const createTimeConfig = async (req, res) => {
  try {
    const { courtGroupId } = req.params;
    const userId = req.user._id;
    const userType = req.user.userType;
    const { timeRange, daysOfWeek, sportType, configuration, courtIds, pricePerHour } = req.body;

    // Verify ownership if not admin
    if (userType !== 'admin') {
      const courtGroup = await CourtGroup.findOne({ _id: courtGroupId, createdBy: userId });
      if (!courtGroup) {
        return res.status(403).json({ message: 'Bạn không có quyền tạo cấu hình cho nhóm sân này' });
      }
    }

    // Validate time range
    if (!timeRange || !timeRange.start || !timeRange.end) {
      return res.status(400).json({ message: 'Vui lòng cung cấp khung giờ (start, end)' });
    }

    if (!pricePerHour || pricePerHour <= 0) {
      return res.status(400).json({ message: 'Vui lòng cung cấp giá/giờ hợp lệ' });
    }

    // Check for overlaps with existing configs for ANY of the selected courts
    const overlappingConfig = await TimeConfig.findOne({
      courtGroupId,
      isActive: true,
      courtIds: { $in: courtIds },
      daysOfWeek: { $in: daysOfWeek || [0, 1, 2, 3, 4, 5, 6] },
      $or: [
        {
          'timeRange.start': { $lt: timeRange.end },
          'timeRange.end': { $gt: timeRange.start }
        }
      ]
    }).populate('courtIds', 'name');

    if (overlappingConfig) {
      // Find which specific court overlaps
      const overlapCourt = overlappingConfig.courtIds.find(c => 
        courtIds.some(id => id.toString() === c._id.toString())
      );
      
      return res.status(400).json({ 
        message: `Sân "${overlapCourt?.name || 'con'}" đã được gán cấu hình trong khung giờ ${overlappingConfig.timeRange.start} - ${overlappingConfig.timeRange.end} vào các ngày này.` 
      });
    }

    // Create TimeConfig
    const timeConfig = await TimeConfig.create({
      courtGroupId,
      timeRange,
      daysOfWeek: daysOfWeek || [0,1,2,3,4,5,6],
      sportType,
      configuration,
      courtIds: courtIds || [],
      pricePerHour: Number(pricePerHour),
      createdBy: userId
    });

    await timeConfig.populate('sportType', 'name');
    await timeConfig.populate('courtIds', 'name');

    return res.status(201).json({
      message: 'Tạo cấu hình thời gian thành công',
      timeConfig
    });
  } catch (error) {
    console.error('Error creating time config:', error);
    return res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

// === UPDATE TimeConfig (Owner only) ===
const updateTimeConfig = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const userType = req.user.userType;
    const updates = req.body;

    const timeConfig = await TimeConfig.findById(id).populate('courtGroupId');
    
    if (!timeConfig) {
      return res.status(404).json({ message: 'Không tìm thấy cấu hình' });
    }

    // Verify ownership if not admin
    if (userType !== 'admin') {
      const ownerId = timeConfig.courtGroupId?.createdBy;
      if (!ownerId || ownerId.toString() !== userId.toString()) {
        return res.status(403).json({ message: 'Bạn không có quyền sửa cấu hình này' });
      }
    }

    // Check for overlaps with other existing configs
    const newTimeRange = updates.timeRange || timeConfig.timeRange;
    const newDaysOfWeek = updates.daysOfWeek || timeConfig.daysOfWeek;
    const newCourtIds = updates.courtIds || timeConfig.courtIds;

    const overlappingConfig = await TimeConfig.findOne({
      courtGroupId: timeConfig.courtGroupId._id,
      isActive: true,
      _id: { $ne: id },
      courtIds: { $in: newCourtIds },
      daysOfWeek: { $in: newDaysOfWeek },
      $or: [
        {
          'timeRange.start': { $lt: newTimeRange.end },
          'timeRange.end': { $gt: newTimeRange.start }
        }
      ]
    }).populate('courtIds', 'name');

    if (overlappingConfig) {
      const overlapCourt = overlappingConfig.courtIds.find(c => 
        newCourtIds.some(targetId => targetId.toString() === c._id.toString())
      );
      return res.status(400).json({ 
        message: `Sân "${overlapCourt?.name || 'con'}" đã được gán cấu hình trong khung giờ ${overlappingConfig.timeRange.start} - ${overlappingConfig.timeRange.end} vào các ngày này.` 
      });
    }

    // Update allowed fields
    const allowedUpdates = ['timeRange', 'daysOfWeek', 'sportType', 'configuration', 'isActive', 'courtIds', 'pricePerHour'];
    Object.keys(updates).forEach(key => {
      if (allowedUpdates.includes(key)) {
        if (key === 'pricePerHour') {
           timeConfig[key] = Number(updates[key]);
        } else {
           timeConfig[key] = updates[key];
        }
      }
    });

    await timeConfig.save();
    await timeConfig.populate('sportType', 'name');
    await timeConfig.populate('courtIds', 'name');
    
    return res.status(200).json({
      message: 'Cập nhật cấu hình thành công',
      timeConfig
    });
  } catch (error) {
    console.error('SERVER ERROR IN UPDATE TIMECONFIG:', error);
    return res.status(500).json({ 
      message: 'Lỗi server khi cập nhật cấu hình', 
      error: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
};

// === DELETE TimeConfig (Owner only) ===
const deleteTimeConfig = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const userType = req.user.userType;

    const timeConfig = await TimeConfig.findById(id).populate('courtGroupId');
    
    if (!timeConfig) {
      return res.status(404).json({ message: 'Không tìm thấy cấu hình' });
    }

    // Verify ownership if not admin
    if (userType !== 'admin' && timeConfig.courtGroupId.createdBy.toString() !== userId.toString()) {
      return res.status(403).json({ message: 'Bạn không có quyền xóa cấu hình này' });
    }

    // Soft delete
    timeConfig.isActive = false;
    await timeConfig.save();

    return res.status(200).json({
      message: 'Xóa cấu hình thành công'
    });
  } catch (error) {
    console.error('Error deleting time config:', error);
    return res.status(500).json({ message: 'Lỗi server', error: error.message });
  }
};

module.exports = {
  getTimeConfigs,
  getTimeConfigById,
  createTimeConfig,
  updateTimeConfig,
  deleteTimeConfig
};
