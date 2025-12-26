const Court = require('../models/Court');
const CourtGroup = require('../models/CourtGroup');
const Booking = require('../models/Booking');
const BookingDetail = require('../models/BookingDetail');
const TimeConfig = require('../models/TimeConfig'); // NEW

// Lấy ra sân lớn theo khu vực
const getNearbyCourtGroups = async (req, res) => {
  try {
    const { province, district } = req.query;

    // Nếu không có tỉnh hoặc quận, trả về tất cả nhóm sân
    if (!province || !district) {
      const courtGroups = await CourtGroup.find({ status: 'approved' })
        .select(
          'name address district province phoneNumber images openTime closeTime rating description createdBy createdAt'
        );
      return res.status(200).json(courtGroups);
    }

    // Tìm sân theo tỉnh + quận
    const courtGroups = await CourtGroup.find({
      status: 'approved',
      province: { $regex: new RegExp(province, 'i') },
      district: { $regex: new RegExp(district, 'i') }
    })
    .select(
      'name address district province phoneNumber images openTime closeTime rating description createdBy createdAt'
    );

    return res.status(200).json(courtGroups);
  } catch (error) {
    console.error('Lỗi khi lấy courtGroup theo khu vực:', error);
    return res.status(500).json({ message: 'Lỗi server khi lấy sân theo khu vực.' });
  }
};

// Lấy ra sân lớn theo id
const getCourtGroupById = async (req, res) => {
  try {
    const { groupId } = req.params;

    if (!groupId) {
      return res.status(400).json({ message: 'Thiếu groupId trong URL.' });
    }

    const courtGroup = await CourtGroup.findOne({ _id: groupId, status: 'approved' });

    if (!courtGroup) {
      return res.status(404).json({ message: 'Không tìm thấy sân.' });
    }

    return res.status(200).json(courtGroup);
  } catch (error) {
    console.error('Lỗi khi lấy sân lớn theo ID:', error);
    return res.status(500).json({ message: 'Lỗi server.' });
  }
};

// Tìm kiếm sân - NEW: Search by TimeConfig.sportType
const searchCourtGroups = async (req, res) => {
  try {
    const { type, city, district } = req.query;
    const query = { status: 'approved' };
    if (type) {
      const typeMap = {
        'bong-da': 'Bóng đá',
        'cau-long': 'Cầu lông',
        'tennis': 'Tennis',
        'bong-ban': 'Bóng bàn',
        'bong-ro': 'Bóng rổ'
      };
      const mapped = typeMap[type] || type;

      // Find sport by name first
      const Sport = require('../models/Sport');
      const sport = await Sport.findOne({ name: { $regex: new RegExp(mapped, 'i') } });
      if (sport) {
        const timeConfigs = await require('../models/TimeConfig').find({
          sportType: sport._id,
          isActive: true
        }).distinct('courtGroupId');

        query._id = { $in: timeConfigs };
      } else {
        // Fallback for types not in Sport model: hide or search by non-existent ID
        query._id = new require('mongoose').Types.ObjectId();
      }
    }

    // Lọc theo tỉnh/thành
    if (city) {
      query.province = { $regex: new RegExp(city, 'i') };
    }

    // Lọc theo quận/huyện
    if (district) {
      query.district = { $regex: new RegExp(district, 'i') };
    }

    const courtGroups = await CourtGroup.find(query)
      .select(
        'name address district province images phoneNumber openTime closeTime rating'
      );

    const results = courtGroups.map(court => ({
      ...court.toObject(),
      distance: 0.0
    }));

    return res.status(200).json(results);
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({ message: 'Lỗi server khi tìm kiếm sân.' });
  }
};

// Lấy các sân theo thể loại - NEW: Search by TimeConfig
const getCourtGroupsByFilter = async (req, res) => {
  try {
    const { type, city, district } = req.query;
    const query = { status: 'approved' };

    if (type) {
      const typeMap = {
        'bong-da': 'Bóng đá',
        'cau-long': 'Cầu lông',
        'tennis': 'Tennis',
        'bong-ban': 'Bóng bàn',
        'bong-ro': 'Bóng rổ'
      };
      const mapped = typeMap[type] || type;

      const Sport = require('../models/Sport');
      const sport = await Sport.findOne({ name: { $regex: new RegExp(mapped, 'i') } });
      if (sport) {
        const timeConfigs = await require('../models/TimeConfig').find({
          sportType: sport._id,
          isActive: true
        }).distinct('courtGroupId');

        query._id = { $in: timeConfigs };
      } else {
        // Fallback for types not in Sport model: hide or search by non-existent ID
        query._id = new require('mongoose').Types.ObjectId();
      }
    }

    // Lọc theo tỉnh/thành
    if (city) {
      query.province = { $regex: new RegExp(city, 'i') };
    }

    // Lọc theo quận/huyện
    if (district) {
      query.district = { $regex: new RegExp(district, 'i') };
    }

    const courtGroups = await CourtGroup.find(query).select(
      'name type address district province phoneNumber images openTime closeTime rating'
    );

    const results = courtGroups.map(court => ({
      ...court.toObject(),
      distance: 0.0
    }));

    return res.status(200).json(results);
  } catch (err) {
    console.error('Lỗi khi lọc sân:', err);
    return res.status(500).json({ message: 'Lỗi server khi lọc sân theo loại và khu vực.' });
  }
};

// Lấy ra giờ trống trong sân nhỏ (đã cập nhật để dùng TimeConfig)
const getAvailableTimeSlots = async (req, res) => {
  try {
    const { courtId } = req.params;
    const { date } = req.query;

    if (!courtId || !date) {
      return res.status(400).json({ message: 'Thiếu courtId hoặc date' });
    }

    const court = await Court.findById(courtId).populate('groupId');
    if (!court) {
      return res.status(404).json({ message: 'Không tìm thấy sân' });
    }

    const bookingDate = new Date(date);
    const day = bookingDate.getDay();

    // 1. Tìm tất cả TimeConfig áp dụng cho sân này vào thứ này
    const configs = await TimeConfig.find({
      courtIds: courtId,
      daysOfWeek: day,
      isActive: true
    }).populate('sportType', 'name');

    const allSlots = [];
    for (const config of configs) {
      const [startHour] = config.timeRange.start.split(':').map(Number);
      const [endHour] = config.timeRange.end.split(':').map(Number);
      
      for (let hour = startHour; hour < endHour; hour++) {
        const startTime = `${hour.toString().padStart(2, '0')}:00`;
        const endTime = `${(hour + 1).toString().padStart(2, '0')}:00`;
        allSlots.push({ 
          startTime, 
          endTime, 
          sportType: config.sportType?.name || 'Khác',
          sportId: config.sportType?._id,
          price: config.pricePerHour
        });
      }
    }

    // 2. Xác định các sân liên quan (Hierarchy) để kiểm tra xung đột
    const relatedCourtIds = [courtId];
    
    // Tìm Cha (ngược lên trên)
    let currentParentId = court.parentCourtId;
    while (currentParentId) {
      relatedCourtIds.push(currentParentId.toString());
      const parent = await Court.findById(currentParentId);
      currentParentId = parent ? parent.parentCourtId : null;
    }

    // Tìm Con (xuôi xuống dưới - sử dụng đệ quy nhẹ)
    const findChildrenIds = async (childIds) => {
      let ids = [...childIds];
      for (const id of childIds) {
        const child = await Court.findById(id);
        if (child && child.childCourtIds && child.childCourtIds.length > 0) {
          const grandChildren = await findChildrenIds(child.childCourtIds);
          ids = [...ids, ...grandChildren];
        }
      }
      return ids;
    };
    
    if (court.childCourtIds && court.childCourtIds.length > 0) {
      const childrenIds = await findChildrenIds(court.childCourtIds);
      childrenIds.forEach(id => {
        if (!relatedCourtIds.includes(id.toString())) {
          relatedCourtIds.push(id.toString());
        }
      });
    }

    // 3. Tìm các lượt đặt sân đã có cho tất cả các sân liên quan
    const bookedDetails = await BookingDetail.find({
      status: 'active'
    }).populate({
      path: 'bookingId',
      match: {
        courtId: { $in: relatedCourtIds },
        bookingDate: {
          $gte: new Date(date).setHours(0, 0, 0, 0),
          $lt: new Date(date).setHours(23, 59, 59, 999)
        },
        status: { $nin: ['cancelled'] }
      }
    });

    const bookedStartTimes = bookedDetails
      .filter(d => d.bookingId)
      .map(d => d.timeSlot.startTime);

    // Lọc ra các slot còn trống
    let available = allSlots.filter(slot => !bookedStartTimes.includes(slot.startTime));

    // Lọc bỏ các khung giờ đã qua trong ngày hiện tại
    const now = new Date();
    const selectedDate = new Date(date);
    available = available.filter(slot => {
      const [sh, sm] = slot.startTime.split(':');
      const slotDateTime = new Date(selectedDate);
      slotDateTime.setHours(parseInt(sh), parseInt(sm), 0, 0);
      return slotDateTime > now;
    });

    res.json(available);
  } catch (err) {
    console.error('Get available slots error:', err);
    res.status(500).json({ message: 'Lỗi server', error: err.message });
  }
};

// Lấy ra sân nhỏ của sân lớn theo id
const getCourtsByGroupId = async (req, res) => {
  try {
    const { groupId } = req.query;

    if (!groupId) {
      return res.status(400).json({ message: 'Thiếu groupId trong query' });
    }

    const courts = await Court.find({ groupId })
      .sort({ name: 1 });

    res.status(200).json(courts);
  } catch (err) {
    console.error('Lỗi lấy danh sách sân nhỏ:', err);
    res.status(500).json({ message: 'Lỗi server' });
  }
};

module.exports = {
  getCourtsByGroupId, getAvailableTimeSlots, getNearbyCourtGroups,
  searchCourtGroups, getCourtGroupsByFilter, getCourtGroupById
};
