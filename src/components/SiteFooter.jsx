import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone, Mail, MapPin, Clock } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { getStoredAuthUser } from '../utils/authSecurity';

export default function SiteFooter({ compact = false }) {
  const [authUser, setAuthUser] = useState(() => getStoredAuthUser());

  useEffect(() => {
    const sync = () => setAuthUser(getStoredAuthUser());
    window.addEventListener('onl-auth-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('onl-auth-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const isTeacherOrAdmin = authUser?.role === 'teacher' || authUser?.role === 'super_admin';
  const isSuperAdmin = authUser?.role === 'super_admin';

  return (
    <footer
      className={`bg-gradient-to-br from-[#255456] via-[#007575] to-[#006D5B] text-white border-t border-[#48D1CC]/30 relative overflow-hidden ${
        compact ? 'rounded-3xl mt-8 shadow-xl' : 'mt-16'
      }`}
    >
      {/* Nền ảnh & ánh sáng trang trí mềm */}
      <img
        src="/images/hero-home-bg.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover opacity-10 pointer-events-none select-none"
      />
      <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#7FFFD4]/15 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-[#00CED1]/15 blur-3xl pointer-events-none" />

      <div
        className={`relative z-10 mx-auto ${
          compact ? 'px-6 md:px-8 py-10' : 'max-w-[1400px] px-4 lg:px-6 py-12'
        }`}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
          {/* Cột 1: Giới thiệu thương hiệu & Mạng xã hội */}
          <div className="space-y-4">
            <BrandLogo variant="light" subtitle="Học & Thi Trực Tuyến" />
            <p className="text-sm text-[#AFEEEE] leading-relaxed">
              Nền tảng giáo dục trực tuyến chuyên nghiệp kết nối học sinh, giáo viên và kho khóa học, bài giảng, đề thi chuẩn hóa toàn quốc.
            </p>
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#7FFFD4]">
                Kết nối cùng Onl-Learning
              </p>
              <div className="flex items-center gap-3">
                {/* Facebook */}
                <a
                  href="https://www.facebook.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Facebook Onl-Learning"
                  className="w-10 h-10 rounded-xl bg-[#1877F2]/90 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-md hover:scale-110 transition-transform"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
                    <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.84c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.9h2.78l-.44 2.91h-2.34V22c4.78-.76 8.43-4.92 8.43-9.94z" />
                  </svg>
                </a>

                {/* Instagram */}
                <a
                  href="https://www.instagram.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Instagram Onl-Learning"
                  className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] border border-white/25 text-white flex items-center justify-center shadow-md hover:scale-110 transition-transform"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
                    <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2zm0 2A3.75 3.75 0 0 0 4 7.75v8.5A3.75 3.75 0 0 0 7.75 20h8.5A3.75 3.75 0 0 0 20 16.25v-8.5A3.75 3.75 0 0 0 16.25 4h-8.5zm9.5 1.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5zM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
                  </svg>
                </a>

                {/* YouTube */}
                <a
                  href="https://www.youtube.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="YouTube Onl-Learning"
                  className="w-10 h-10 rounded-xl bg-[#FF0000]/90 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-md hover:scale-110 transition-transform"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
                    <path d="M23.5 6.2a3 3 0 0 0-2.1-2.12C19.54 3.5 12 3.5 12 3.5s-7.54 0-9.4.58A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.12c1.86.58 9.4.58 9.4.58s7.54 0 9.4-.58a3 3 0 0 0 2.1-2.12A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.6 15.5v-7l6.2 3.5-6.2 3.5z" />
                  </svg>
                </a>

                {/* TikTok */}
                <a
                  href="https://www.tiktok.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="TikTok Onl-Learning"
                  className="w-10 h-10 rounded-xl bg-[#111111]/85 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-md hover:scale-110 transition-transform"
                >
                  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298 0 .593.046.87.14V9.4a6.33 6.33 0 0 0-.87-.06A6.34 6.34 0 0 0 3.15 15.7a6.34 6.34 0 0 0 10.82 4.48A6.3 6.3 0 0 0 15.82 15.7V8.76a8.18 8.18 0 0 0 4.77 1.52V6.83c-.34 0-.67-.05-1-.14z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          {/* Cột 2: Thông tin nền tảng */}
          <div>
            <h4 className="text-sm font-black uppercase tracking-wider text-[#7FFFD4] mb-4">
              Thông tin nền tảng
            </h4>
            <ul className="space-y-2.5 text-sm text-[#AFEEEE]">
              <li><Link to="/" className="hover:text-white transition-colors">Đội ngũ Giáo viên</Link></li>
              <li><Link to="/courses" className="hover:text-white transition-colors">Danh mục Khóa học</Link></li>
              <li><Link to="/exams" className="hover:text-white transition-colors">Kho Đề Luyện Thi</Link></li>
              <li><Link to="/my-classes" className="hover:text-white transition-colors">Lớp học trực tuyến</Link></li>
              <li><Link to="/community" className="hover:text-white transition-colors">Cộng đồng Hỏi đáp</Link></li>
            </ul>
          </div>

          {/* Cột 3: Tài khoản & Tiện ích (Phân quyền theo đúng vai trò) */}
          <div>
            <h4 className="text-sm font-black uppercase tracking-wider text-[#7FFFD4] mb-4">
              Tài khoản & Tiện ích
            </h4>
            <ul className="space-y-2.5 text-sm text-[#AFEEEE]">
              <li>
                <Link to={authUser ? '/profile' : '/auth'} className="hover:text-white transition-colors">
                  {authUser ? 'Thông tin tài khoản' : 'Đăng nhập / Đăng ký'}
                </Link>
              </li>
              <li><Link to="/exams" className="hover:text-white transition-colors">Luyện đề &amp; Xem điểm</Link></li>
              <li><Link to="/my-classes" className="hover:text-white transition-colors">Lớp học của tôi</Link></li>
              {isTeacherOrAdmin && (
                <>
                  <li><Link to="/admin" className="hover:text-white transition-colors">Cổng Giáo viên</Link></li>
                  <li><Link to="/admin/smart-upload" className="hover:text-white transition-colors">Tải &amp; Soạn đề thông minh</Link></li>
                  <li><Link to="/admin/library" className="hover:text-white transition-colors">Ngân hàng câu hỏi</Link></li>
                </>
              )}
              {isSuperAdmin && (
                <li><Link to="/super-admin" className="hover:text-white transition-colors font-bold text-[#7FFFD4]">Bảng điều khiển Quản trị</Link></li>
              )}
            </ul>
          </div>

          {/* Cột 4: Liên hệ & Hotline */}
          <div>
            <h4 className="text-sm font-black uppercase tracking-wider text-[#7FFFD4] mb-4">
              Liên hệ & Hỗ trợ
            </h4>
            <ul className="space-y-3 text-sm text-[#AFEEEE]">
              <li className="flex items-start gap-2.5">
                <Phone size={16} className="text-[#7FFFD4] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <a href="tel:19006868" className="block font-bold text-white hover:text-[#7FFFD4]">
                    Hotline: 1900 6868
                  </a>
                  <a href="tel:0988246810" className="block hover:text-white">
                    Tư vấn khóa học: 0988 246 810
                  </a>
                </div>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail size={16} className="text-[#7FFFD4] shrink-0" />
                <a href="mailto:hotro@onl-learning.vn" className="hover:text-white">
                  hotro@onl-learning.vn
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin size={16} className="text-[#7FFFD4] shrink-0 mt-0.5" />
                <span>Tầng 8, Tòa nhà EduTech Center, 68 Trần Duy Hưng, Cầu Giấy, Hà Nội</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Clock size={16} className="text-[#7FFFD4] shrink-0" />
                <span>Hỗ trợ: 08:00 – 22:00 (Thứ 2 – Chủ Nhật)</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Thanh bản quyền */}
        <div className="mt-8 pt-5 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#AFEEEE]">
          <div className="flex flex-wrap items-center justify-center gap-5">
            <a
              href="#privacy"
              onClick={(e) => {
                e.preventDefault();
                alert('Chính sách bảo mật thông tin học viên Onl-Learning.');
              }}
              className="hover:text-white underline-offset-4 hover:underline"
            >
              Chính sách bảo mật
            </a>
            <a
              href="#terms"
              onClick={(e) => {
                e.preventDefault();
                alert('Điều khoản sử dụng nền tảng học trực tuyến Onl-Learning.');
              }}
              className="hover:text-white underline-offset-4 hover:underline"
            >
              Điều khoản sử dụng
            </a>
            <a
              href="#policy"
              onClick={(e) => {
                e.preventDefault();
                alert('Quy chế hoạt động & hỗ trợ học phí Onl-Learning.');
              }}
              className="hover:text-white underline-offset-4 hover:underline"
            >
              Quy chế hoạt động
            </a>
          </div>
          <p className="font-medium">© 2026 Copyright to Onl-Learning. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
