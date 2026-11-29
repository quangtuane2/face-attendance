// Android Emulator dùng 10.0.2.2 để truy cập máy host.
// Nếu chạy trên điện thoại thật, thay bằng IPv4 Wi-Fi của máy tính
// (ví dụ: http://192.168.1.21:8080) và cho phép cổng 8080 qua firewall.

export const API_BASE_URL = 'http://10.0.2.2:8080';

export const API_TIMEOUT = 15000; // 15 giây
