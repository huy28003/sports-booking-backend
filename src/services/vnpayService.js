const crypto = require('crypto');
const querystring = require('querystring');

class VNPayService {
  constructor() {
    this.vnpUrl = (process.env.VNP_URL || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html').trim();
    this.tmnCode = (process.env.VNP_TMN_CODE || 'MMPBZART').trim();
    this.hashSecret = (process.env.VNP_HASH_SECRET || '67547UT013PD8YY5C7EY4G65VCDQ1SR5').trim();
    this.returnUrl = (process.env.VNP_RETURN_URL || 'http://localhost:5000/api/payments/vnpay-return').trim();
  }

  formatDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hour = String(date.getHours()).padStart(2, '0');
    const minute = String(date.getMinutes()).padStart(2, '0');
    const second = String(date.getSeconds()).padStart(2, '0');
    return `${year}${month}${day}${hour}${minute}${second}`;
  }

  createPaymentUrl(orderId, amount, orderInfo, ipAddr) {
    const createDate = this.formatDate(new Date());
    
    // Clean IP Address
    let vnp_IpAddr = (ipAddr || '127.0.0.1').split(',')[0].trim();
    if (vnp_IpAddr.includes('::ffff:')) {
      vnp_IpAddr = vnp_IpAddr.replace('::ffff:', '');
    }
    if (vnp_IpAddr === '::1' || vnp_IpAddr === 'localhost') {
      vnp_IpAddr = '127.0.0.1';
    }

    let vnp_Params = {
      'vnp_Version': '2.1.0',
      'vnp_Command': 'pay',
      'vnp_TmnCode': this.tmnCode,
      'vnp_Locale': 'vn',
      'vnp_CurrCode': 'VND',
      'vnp_TxnRef': orderId,
      'vnp_OrderInfo': orderInfo,
      'vnp_OrderType': 'billpayment',
      'vnp_Amount': Math.round(amount * 100).toString(),
      'vnp_ReturnUrl': this.returnUrl,
      'vnp_IpAddr': vnp_IpAddr,
      'vnp_CreateDate': createDate
    };

    // 1. Sắp xếp params theo alphabet
    const sortedKeys = Object.keys(vnp_Params).sort();
    
    // 2. Tạo chuỗi hashing chuẩn RFC 1738 (dấu cách thành +)
    const signData = sortedKeys
      .map(key => {
        const value = vnp_Params[key];
        return `${encodeURIComponent(key)}=${encodeURIComponent(value).replace(/%20/g, "+")}`;
      })
      .join('&');
    
    // 3. HMAC-SHA512
    const hmac = crypto.createHmac('sha512', this.hashSecret);
    const signed = hmac.update(Buffer.from(signData, 'utf-8')).digest('hex');
    
    // 4. Tạo URL kết quả cực kỳ chuẩn xác
    const finalUrl = this.vnpUrl + '?' + signData + '&vnp_SecureHash=' + signed;

    return finalUrl;
  }

  verifyReturnUrl(vnpParams) {
    const secureHash = vnpParams['vnp_SecureHash'];
    delete vnpParams['vnp_SecureHash'];
    delete vnpParams['vnp_SecureHashType'];

    const sortedKeys = Object.keys(vnpParams).sort();
    const signData = sortedKeys
      .map(key => {
        const value = vnpParams[key];
        return `${encodeURIComponent(key)}=${encodeURIComponent(value).replace(/%20/g, "+")}`;
      })
      .join('&');

    const hmac = crypto.createHmac('sha512', this.hashSecret);
    const signed = hmac.update(Buffer.from(signData, 'utf-8')).digest('hex');

    return secureHash === signed;
  }
}

module.exports = new VNPayService();
