import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home, BookOpen, FileText, GraduationCap, MessageSquare,
  Settings, ShieldAlert, User, Menu, X, LogIn, LogOut
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import NotificationBell from '../components/NotificationBell';
import SiteFooter from '../components/SiteFooter';
import IosPageTransition from '../components/IosPageTransition';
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
      {/* 2. NỘI DUNG TỪNG TRANG CHỨC NĂNG RIÊNG BIỆT (CHUYỂN CẢNH iOS)    */}
      {/* ================================================================= */}
      <main className="flex-1 w-full">
        <IosPageTransition>
          <Outlet />
        </IosPageTransition>
      </main>

      {/* ================================================================= */}
      {/* 3. FOOTER DÙNG CHUNG (KHÔNG TRÙNG LẶP CODE)                       */}
      {/* ================================================================= */}
      <SiteFooter />
    </div>
  );
}
