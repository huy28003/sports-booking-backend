const nodemailer = require('nodemailer');

const sendEmail = async (options) => {
  // 1. Tạo transporter (ví dụ sử dụng Mailtrap cho môi trường phát triển)
  const transporter = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.mailtrap.io',
    port: process.env.EMAIL_PORT || 2525,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });

  // 2. Định nghĩa nội dung email
  const mailOptions = {
    from: 'Hasaki Sports <noreply@hasaki.vn>',
    to: options.email,
    subject: options.subject,
    text: options.message,
    // html: options.html
  };

  // 3. Thực hiện gửi email
  await transporter.sendMail(mailOptions);
};

module.exports = sendEmail;
