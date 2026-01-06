const Court = require('../models/Court');
const CourtGroup = require('../models/CourtGroup');
const Booking = require('../models/Booking');
const BookingDetail = require('../models/BookingDetail');
const BookingHistory = require('../models/BookingHistory');
const TimeConfig = require('../models/TimeConfig');
const Sport = require('../models/Sport');
const mongoose = require('mongoose');

const getNearbyCourtGroups = async (req, res) => {
  try {
    const { province, district } = req.query;
// k nhận được boxmap trả hết
    if (!province || !district) {
      const courtGroups = await CourtGroup.find({ status: 'approved' })
        .select(
          'name address district province phoneNumber images openTime closeTime  description createdBy createdAt'
        );
      return res.status(200).json(courtGroups);
    }

    // Tìm sân theo tỉnh quận
    const courtGroups = await CourtGroup.find({
      status: 'approved',
      province: { $regex: province, $options: 'i' },
      district: { $regex: district, $options: 'i' }
    })
    .select(
      'name address district province phoneNumber images openTime closeTime  description createdBy createdAt'
    );

    return res.status(200).json(courtGroups);
  } catch (error) {
    console.error('Lỗi khi lấy courtGroup theo khu vực:', error);
    return res.status(500).json({ message: 'Lỗi server khi lấy sân theo khu vực.' });
  }
};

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


const slugify = (str) => {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD') // Tách dấu
    .replace(/[\u0300-\u036f]/g, '') // Xóa dấu
    .replace(/[đĐ]/g, 'd')
    .replace(/([^0-9a-z-\s])/g, '') // Xóa ký tự đặc biệt
    .replace(/(\s+)/g, '-') // Thay khoảng trắng bằng -
    .replace(/-+/g, '-') // Xóa nhiều - liên tiếp
    .replace(/^-+|-+$/g, ''); // Xóa - ở đầu và cuối
};

const searchCourtGroups = async (req, res) => {   
  try {
    const { type, city, district } = req.query;
    const query = { status: 'approved' };

    if (type) {
      // Lấy tất cả môn thể thao
      const sports = await Sport.find({ isActive: true });
      
      // Tìm môn khớp
      const sport = sports.find(s => 
        slugify(s.name) === type || 
        s.name.toLowerCase() === type.toLowerCase()
      );

      if (sport) {
        const timeConfigs = await TimeConfig.find({
          sportType: sport._id,
          isActive: true
        }).distinct('courtGroupId');

        query._id = { $in: timeConfigs };
      } else {
       
        query._id = new mongoose.Types.ObjectId();
      }
    }

    if (city) {
      query.province = { $regex: city,$options: 'i' };
    }

    if (district) {
      query.district = { $regex: district,$options: 'i' };
    }

    const courtGroups = await CourtGroup.find(query)
      .select(
        'name address district province images phoneNumber openTime closeTime '
      );

    return res.status(200).json(courtGroups);
  } catch (err) {
    console.error('Search error:', err);
    return res.status(500).json({ message: 'Lỗi server khi tìm kiếm sân.' });
  }
};

// Lấy ra giờ trống trong sân nhỏ 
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
  getCourtsByGroupId, 
  getAvailableTimeSlots, 
  getNearbyCourtGroups,
  searchCourtGroups, 
  getCourtGroupById
};
