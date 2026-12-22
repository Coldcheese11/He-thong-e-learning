import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home, BookOpen, FileText, GraduationCap, MessageSquare,
  Settings, ShieldAlert, User, Menu, X, Phone, Mail, MapPin, Clock,
  LogIn, LogOut
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import NotificationBell from '../components/NotificationBell';
import {
  clearAuthSession,
  getStoredAuthUser,
  verifySessionWithDatabase,
} from '../utils/authSecurity';

export default function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [authUser, setAuthUser] = useState(() => getStoredAuthUser());

  useEffect(() => {
    let cancelled = false;
    const syncAuth = () => setAuthUser(getStoredAuthUser());
    const verifySilently = async () => {
      const stored = getStoredAuthUser();
      if (!stored) {
        if (!cancelled) setAuthUser(null);
        return;
      }
      const res = await verifySessionWithDatabase();
      if (!cancelled) {
        setAuthUser(res.user || getStoredAuthUser());
      }
    };

    verifySilently();
    window.addEventListener('onl-auth-updated', syncAuth);
    window.addEventListener('storage', verifySilently);
    return () => {
      cancelled = true;
      window.removeEventListener('onl-auth-updated', syncAuth);
      window.removeEventListener('storage', verifySilently);
    };
  }, []);

  const handleLogout = () => {
    clearAuthSession();
    setAuthUser(null);
    setIsMobileMenuOpen(false);
    navigate('/');
  };

  const isTeacherOrAdmin = authUser?.role === 'teacher' || authUser?.role === 'super_admin';
  const isSuperAdmin = authUser?.role === 'super_admin';

  const allNavItems = [
    { path: '/', label: 'Trang Chủ', icon: Home, exact: true },
    { path: '/courses', label: 'Khóa Học', icon: BookOpen },
    { path: '/exams', label: 'Luyện Đề', icon: FileText },
    { path: '/my-classes', label: 'Lớp Học', icon: GraduationCap },
    { path: '/community', label: 'Cộng Đồng', icon: MessageSquare },
    { path: '/admin', label: 'Giáo Viên', icon: Settings, teacherOnly: true },
  ];

  // Chỉ hiện cổng Giáo Viên khi đã đăng nhập bằng tài khoản Giáo viên hoặc SuperAdmin
  const navItems = allNavItems.filter((item) => !item.teacherOnly || isTeacherOrAdmin);

  const isActive = (path, exact = false) => {
    if (exact) return location.pathname === path || location.pathname.startsWith('/teachers/');
    return location.pathname.startsWith(path);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4FAFA] text-[#173537]">
      {/* ================================================================= */}
      {/* 1. NAVBAR 1 DÒNG THẲNG HÀNG — MỖI VÙNG 1 Ô TÁCH BIỆT             */}
      {/* ================================================================= */}
      <header className="bg-white/95 backdrop-blur-md border-b border-[#AFEEEE]/80 sticky top-0 z-50 shadow-sm">
        <div className="max-w-[1400px] mx-auto px-4 lg:px-6 h-20 flex items-center justify-between gap-3">
          {/* Logo Thương hiệu */}
          <Link to="/" className="shrink-0">
            <BrandLogo subtitle="Học & Thi Trực Tuyến" />
          </Link>

          {/* Nhóm menu chính (thẳng 1 hàng, không rớt dòng, mỗi mục là 1 ô riêng biệt) */}
          <nav className="hidden xl:flex items-center gap-2 overflow-x-auto no-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.path, item.exact);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-md shadow-[#48D1CC]/30'
                      : 'bg-[#F4FAFA] text-[#255456] border-[#AFEEEE] hover:border-[#00CED1] hover:bg-[#AFEEEE]/35 hover:text-[#007575]'
                  }`}
                >
                  <Icon size={15} className="shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Nhóm nút chức năng hệ thống bên phải (Ẩn hoàn toàn nút Quản Trị với khách/học sinh/giáo viên) */}
          <div className="hidden xl:flex items-center gap-2 shrink-0 pl-2 border-l border-[#AFEEEE]">
            {isSuperAdmin && (
              <Link
                to="/super-admin"
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                  location.pathname === '/super-admin'
                    ? 'bg-[#255456] text-[#7FFFD4] border-[#255456] shadow-md'
                    : 'bg-[#255456]/95 text-[#7FFFD4] border-[#367588] hover:bg-[#007575] hover:text-white'
                }`}
              >
                <ShieldAlert size={15} className="shrink-0" />
                <span>Quản Trị</span>
              </Link>
            )}

            <NotificationBell />

            {authUser ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/profile')}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 transition-all max-w-[165px] ${
                    location.pathname === '/profile'
                      ? 'bg-[#008B8B] text-white border-[#008B8B]'
                      : 'bg-white text-[#255456] border-[#5F9EA0]/40 hover:border-[#008B8B] hover:bg-[#AFEEEE]/30'
                  }`}
                  title={`Hồ sơ: ${authUser.name}`}
                >
                  <User size={15} className="shrink-0 text-[#008B8B]" />
                  <span className="truncate">{authUser.name}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#AFEEEE]/60 text-[#007575] font-black shrink-0">
                    {authUser.role === 'teacher' ? 'GV' : authUser.role === 'super_admin' ? 'AD' : 'HS'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center justify-center p-2 rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-600 hover:text-white transition-colors shrink-0"
                  title="Đăng xuất"
                >
                  <LogOut size={15} />
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-black whitespace-nowrap shrink-0 transition-all ${
                  location.pathname === '/auth'
                    ? 'bg-[#006D5B] text-white border-[#006D5B]'
                    : 'bg-[#008B8B] text-white border-[#008B8B] hover:bg-[#006D5B] shadow-sm'
                }`}
              >
                <LogIn size={15} className="shrink-0" />
                <span>Đăng Nhập</span>
              </Link>
            )}
          </div>

          {/* Nút Menu Tablet & Mobile */}
          <div className="flex xl:hidden items-center gap-2 shrink-0">
            <NotificationBell showToastPopup={false} />
            <button
              type="button"
              onClick={() => navigate(authUser ? '/profile' : '/auth')}
              className="p-2.5 rounded-xl border border-[#AFEEEE] bg-[#F4FAFA] text-[#007575]"
              aria-label={authUser ? 'Hồ sơ' : 'Đăng nhập'}
            >
              {authUser ? <User size={20} /> : <LogIn size={20} />}
            </button>
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2.5 rounded-xl border border-[#AFEEEE] bg-[#F4FAFA] text-[#255456]"
              aria-label="Mở điều hướng"
            >
              {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {/* Drawer Mobile / Tablet */}
        {isMobileMenuOpen && (
          <div className="xl:hidden bg-white border-t border-[#AFEEEE]/70 px-4 py-4 shadow-xl">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path, item.exact);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-2 px-3.5 py-3 rounded-xl border text-sm font-bold whitespace-nowrap ${
                      active
                        ? 'bg-[#008B8B] text-white border-[#008B8B]'
                        : 'bg-[#F4FAFA] text-[#255456] border-[#AFEEEE]'
                    }`}
                  >
                    <Icon size={17} className="shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {isSuperAdmin && (
                <Link
                  to="/super-admin"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center gap-2 px-3.5 py-3 rounded-xl border border-[#367588] bg-[#255456] text-[#7FFFD4] text-sm font-bold whitespace-nowrap justify-center"
                >
                  <ShieldAlert size={17} />
                  <span>Quản Trị</span>
                </Link>
              )}
              {authUser ? (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-2 px-3.5 py-3 rounded-xl border border-red-200 bg-red-50 text-red-600 text-sm font-bold whitespace-nowrap justify-center"
                >
                  <LogOut size={17} />
                  <span>Đăng Xuất</span>
                </button>
              ) : (
                <Link
                  to="/auth"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center gap-2 px-3.5 py-3 rounded-xl border border-[#008B8B] bg-[#008B8B] text-white text-sm font-bold whitespace-nowrap justify-center"
                >
                  <LogIn size={17} />
                  <span>Đăng Nhập / ĐK</span>
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ================================================================= */}
      {/* 2. NỘI DUNG TỪNG TRANG CHỨC NĂNG RIÊNG BIỆT                       */}
      {/* ================================================================= */}
      <main className="flex-1 w-full">
        <Outlet />
      </main>

      {/* ================================================================= */}
      {/* 3. FOOTER CHUYÊN NGHIỆP (GIỚI THIỆU, MXH, HOTLINE, ĐỊA CHỈ)       */}
      {/* ================================================================= */}
      <footer className="mt-16 bg-gradient-to-br from-[#255456] via-[#006D5B] to-[#007575] text-white relative overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#00CED1] via-[#7FFFD4] to-[#40E0D0]"></div>
        <div className="max-w-[1400px] mx-auto px-6 py-14">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
            {/* Cột 1: Thương hiệu + Mạng xã hội */}
            <div className="space-y-4">
              <BrandLogo variant="light" subtitle="Chinh phục điểm 10" />
              <p className="text-sm text-[#AFEEEE] leading-relaxed">
                <strong>Onl-Learning</strong> — Hệ thống giáo dục trực tuyến, luyện thi trắc nghiệm thông minh và cộng đồng học tập chuyên nghiệp dành cho học sinh & giáo viên trên toàn quốc.
              </p>

              {/* 4 Logo MXH chính thức bấm dẫn ra trang */}
              <div className="pt-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#7FFFD4] mb-3">Kết nối với chúng tôi</p>
                <div className="flex items-center gap-3">
                  {/* Facebook */}
                  <a
                    href="https://www.facebook.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Facebook Onl-Learning"
                    className="w-10 h-10 rounded-full bg-[#1877F2] text-white flex items-center justify-center shadow-md hover:scale-110 transition-transform"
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
                    className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white flex items-center justify-center shadow-md hover:scale-110 transition-transform"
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
                    className="w-10 h-10 rounded-full bg-[#FF0000] text-white flex items-center justify-center shadow-md hover:scale-110 transition-transform"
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
                    className="w-10 h-10 rounded-full bg-[#111111] border border-white/25 text-white flex items-center justify-center shadow-md hover:scale-110 transition-transform"
                  >
                    <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298 0 .593.046.87.14V9.4a6.33 6.33 0 0 0-.87-.06A6.34 6.34 0 0 0 3.15 15.7a6.34 6.34 0 0 0 10.82 4.48A6.3 6.3 0 0 0 15.82 15.7V8.76a8.18 8.18 0 0 0 4.77 1.52V6.83c-.34 0-.67-.05-1-.14z" />
                    </svg>
                  </a>
                </div>
              </div>
            </div>

            {/* Cột 2: Thông tin */}
            <div>
              <h4 className="text-sm font-black uppercase tracking-wider text-[#7FFFD4] mb-4">Thông tin nền tảng</h4>
              <ul className="space-y-2.5 text-sm text-[#AFEEEE]">
                <li><Link to="/" className="hover:text-white transition-colors">Đội ngũ Giáo viên</Link></li>
                <li><Link to="/courses" className="hover:text-white transition-colors">Danh mục Khóa học</Link></li>
                <li><Link to="/exams" className="hover:text-white transition-colors">Kho Đề Luyện Thi</Link></li>
                <li><Link to="/my-classes" className="hover:text-white transition-colors">Lớp học trực tuyến</Link></li>
                <li><Link to="/community" className="hover:text-white transition-colors">Cộng đồng Hỏi đáp</Link></li>
              </ul>
            </div>

            {/* Cột 3: Tài khoản & Tiện ích (Phân quyền hiển thị theo đúng vai trò) */}
            <div>
              <h4 className="text-sm font-black uppercase tracking-wider text-[#7FFFD4] mb-4">Tài khoản & Tiện ích</h4>
              <ul className="space-y-2.5 text-sm text-[#AFEEEE]">
                <li><Link to={authUser ? '/profile' : '/auth'} className="hover:text-white transition-colors">{authUser ? 'Thông tin tài khoản' : 'Đăng nhập / Đăng ký'}</Link></li>
                <li><Link to="/exams" className="hover:text-white transition-colors">Luyện đề & Xem điểm</Link></li>
                <li><Link to="/my-classes" className="hover:text-white transition-colors">Lớp học của tôi</Link></li>
                {isTeacherOrAdmin && (
                  <>
                    <li><Link to="/admin" className="hover:text-white transition-colors">Cổng Giáo viên</Link></li>
                    <li><Link to="/admin/smart-upload" className="hover:text-white transition-colors">Tải & Soạn đề thông minh</Link></li>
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
              <h4 className="text-sm font-black uppercase tracking-wider text-[#7FFFD4] mb-4">Liên hệ & Hỗ trợ</h4>
              <ul className="space-y-3 text-sm text-[#AFEEEE]">
                <li className="flex items-start gap-2.5">
                  <Phone size={16} className="text-[#7FFFD4] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <a href="tel:19006868" className="block font-bold text-white hover:text-[#7FFFD4]">Hotline: 1900 6868</a>
                    <a href="tel:0988246810" className="block hover:text-white">Tư vấn khóa học: 0988 246 810</a>
                  </div>
                </li>
                <li className="flex items-center gap-2.5">
                  <Mail size={16} className="text-[#7FFFD4] shrink-0" />
                  <a href="mailto:hotro@onl-learning.vn" className="hover:text-white">hotro@onl-learning.vn</a>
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
          <div className="mt-10 pt-6 border-t border-white/15 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#AFEEEE]">
            <div className="flex flex-wrap items-center justify-center gap-5">
              <a href="#privacy" onClick={(e) => { e.preventDefault(); alert('Chính sách bảo mật thông tin học viên Onl-Learning.'); }} className="hover:text-white underline-offset-4 hover:underline">
                Chính sách bảo mật
              </a>
              <a href="#terms" onClick={(e) => { e.preventDefault(); alert('Điều khoản sử dụng nền tảng học trực tuyến Onl-Learning.'); }} className="hover:text-white underline-offset-4 hover:underline">
                Điều khoản sử dụng
              </a>
              <a href="#policy" onClick={(e) => { e.preventDefault(); alert('Quy chế hoạt động & hỗ trợ học phí Onl-Learning.'); }} className="hover:text-white underline-offset-4 hover:underline">
                Quy chế hoạt động
              </a>
            </div>
            <p className="font-medium">© 2026 Copyright to Onl-Learning. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
