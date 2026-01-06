require('dotenv').config();
const express = require('express');
const connectDB = require('./config/db');
const applyMiddleware = require('./middlewares/globalMiddleware');
const routes = require('./routes');
const { updateExpiredBookings } = require('./services/bookingService');


const app = express();

// Middleware
applyMiddleware(app);

// Serve static files for uploads
app.use('/uploads', express.static('uploads'));

// Sử dụng tất cả các route
app.use('/api', routes);

// Khởi động server
const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    
    // Tự động kiểm tra hết hạn mỗi 10 phút
    setInterval(updateExpiredBookings, 10 * 60 * 1000);
  });
});
