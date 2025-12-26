const Sport = require('../models/Sport');

// Lấy danh sách môn thể thao
const getAllSports = async (req, res) => {
  try {
    const { includeInactive } = req.query;
    const filter = includeInactive === 'true' ? {} : { isActive: true };
    
    const sports = await Sport.find(filter).sort({ name: 1 });
    return res.json(sports);
  } catch (err) {
    console.error('Lỗi lấy danh sách môn thể thao:', err);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Tạo môn thể thao mới (Admin)
const createSport = async (req, res) => {
  try {
    const { name, capacities } = req.body;
    
    // Kiểm tra trùng lặp
    const existing = await Sport.findOne({ name });
    if (existing) {
      return res.status(400).json({ message: 'Môn thể thao này đã tồn tại' });
    }
    
    const newSport = new Sport({ name, capacities });
    await newSport.save();
    
    return res.status(201).json(newSport);
  } catch (err) {
    console.error('Lỗi khi tạo môn thể thao:', err);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Cập nhật thông tin môn thể thao (Admin)
const updateSport = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, capacities, isActive } = req.body;
    
    const updated = await Sport.findByIdAndUpdate(
      id,
      { name, capacities, isActive },
      { new: true }
    );
    
    if (!updated) {
      return res.status(404).json({ message: 'Không tìm thấy môn thể thao' });
    }
    
    return res.json(updated);
  } catch (err) {
    console.error('Lỗi khi cập nhật môn thể thao:', err);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

// Xóa môn thể thao (Admin)
const deleteSport = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Sport.findByIdAndDelete(id);
    
    if (!deleted) {
      return res.status(404).json({ message: 'Không tìm thấy môn thể thao' });
    }
    
    return res.json({ message: 'Xóa môn thể thao thành công' });
  } catch (err) {
    console.error('Lỗi khi xóa môn thể thao:', err);
    return res.status(500).json({ message: 'Lỗi server' });
  }
};

module.exports = {
  getAllSports,
  createSport,
  updateSport,
  deleteSport
};
