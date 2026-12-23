/**
 * Kịch bản kiểm thử chịu tải 1.000 người dùng đồng thời bằng Grafana k6 (chuẩn công nghiệp)
 *
 * Cài k6 miễn phí trên Windows (1 lệnh PowerShell):
 *   winget install Grafana.k6
 *
 * Chạy test tăng dần 50 -> 250 -> 500 -> 1.000 người truy cập cùng lúc lên bản online:
 *   k6 run -e TARGET_URL=https://he-thong-e-learning.pages.dev scripts/load-test-k6.js
 *
 * LƯU Ý AN TOÀN: Kịch bản này chỉ thực hiện các luồng xem trang (GET tĩnh trên Cloudflare CDN)
 * để đo tốc độ phản hồi, độ mượt & tỷ lệ lỗi — KHÔNG spam ghi dữ liệu rác vào Supabase.
 */

import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.TARGET_URL || 'https://he-thong-e-learning.pages.dev';

export const options = {
  stages: [
    { duration: '20s', target: 100 },  // Khởi động lên 100 người cùng lúc
    { duration: '30s', target: 500 },  // Tăng lên 500 người
    { duration: '40s', target: 1000 }, // Đỉnh tải 1.000 người truy cập đồng thời
    { duration: '20s', target: 0 },    // Hạ tải êm
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],     // Tỷ lệ lỗi phải < 1%
    http_req_duration: ['p(95)<1000'],  // 95% người dùng tải xong dưới 1 giây
  },
};

const ROUTES = ['/', '/courses', '/exams', '/community', '/my-classes'];

export default function () {
  const route = ROUTES[Math.floor(Math.random() * ROUTES.length)];
  const res = http.get(`${BASE_URL}${route}`, {
    headers: { 'User-Agent': 'OnlLearning-k6-LoadTest/1.0' },
  });

  check(res, {
    'HTTP 200 OK': (r) => r.status === 200,
    'Có khung ứng dụng React': (r) => r.body && r.body.includes('root'),
    'Có header bảo mật CSP': (r) => Boolean(r.headers['Content-Security-Policy']),
  });

  // Giả lập thời gian học sinh đọc trang 1–3 giây trước khi chuyển mục
  sleep(1 + Math.random() * 2);
}
