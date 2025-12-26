require('dotenv').config();
const mongoose = require('mongoose');
const CourtGroup = require('./src/models/CourtGroup');
const Court = require('./src/models/Court');
const TimeConfig = require('./src/models/TimeConfig');
const Sport = require('./src/models/Sport');
const User = require('./src/models/User');

async function configure() {
  try {
    const mongoUri = process.env.MONGO_URI;
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB Atlas');

    const user = await User.findOne({ email: 'haobui133@gmail.com' });
    const sport = await Sport.findOne({ name: 'Bóng Đá' });
    
    if (!user || !sport) {
      console.error('User or Sport not found');
      process.exit(1);
    }

    const groups = await CourtGroup.find({ createdBy: user._id, address: /Ba Đình/ });
    console.log(`Found ${groups.length} groups to configure`);

    for (const group of groups) {
      const courts = await Court.find({ groupId: group._id });
      console.log(`Configuring group: ${group.name} (${courts.length} courts)`);

      // Xóa config cũ nếu có (để tránh trùng lặp khi chạy lại)
      await TimeConfig.deleteMany({ courtGroupId: group._id });

      // Cấu hình chung cho cả ngày (6:00 - 22:00)
      // Tùy theo tên sân để quyết định giá
      for (const court of courts) {
        let price = 300000; // Mặc định sân 5
        if (court.capacity === '7 người') price = 500000;
        if (court.capacity === '11 người') price = 1000000;

        // Hasaki thì đắt hơn chút
        if (group.name.includes('Hasaki')) price += 50000;
        // Riverside cũng đắt hơn
        if (group.name.includes('Riverside')) price += 100000;

        const startTime = group.openTime || '06:00';
        let endTime = group.closeTime || '22:00';
        if (endTime === '24:00') endTime = '23:59';

        await TimeConfig.create({
          courtGroupId: group._id,
          courtIds: [court._id],
          timeRange: { start: startTime, end: endTime },
          daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
          sportType: sport._id,
          pricePerHour: price,
          createdBy: user._id,
          isActive: true,
          configuration: { type: 'custom', description: 'Cấu hình mặc định' }
        });
        console.log(`  Added TimeConfig for court: ${court.name} - Price: ${price}đ/h`);
      }
    }

    console.log('Configuration completed successfully!');
    mongoose.disconnect();
  } catch (err) {
    console.error('Error configuring time:', err);
    process.exit(1);
  }
}

configure();
