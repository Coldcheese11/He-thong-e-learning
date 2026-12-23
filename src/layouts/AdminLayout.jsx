import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  BookOpen,
  Users,
  LogOut,
  Upload,
  FileText,
  Database,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Video,
  ShieldAlert,
  LogIn,
  ExternalLink,
  BellRing,
  BellOff,
  Radio,
  Wrench,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import NotificationBell from '../components/NotificationBell';
import OnlineStatusWidget from '../components/OnlineStatusWidget';
import SiteFooter from '../components/SiteFooter';
import LiveExamMonitorToast from '../components/LiveExamMonitorToast';
import IosPageTransition from '../components/IosPageTransition';
import { verifySessionWithDatabase } from '../utils/authSecurity';
import {
  getDesktopNotificationPermission,
  isDesktopAlertEnabled,
  isDesktopNotificationSupported,
  requestDesktopNotificationPermission,
  setDesktopAlertEnabled,
} from '../utils/liveExamMonitor';

const MENU_ITEMS = [
  { path: '/admin', icon: Home, label: 'Dashboard', exact: true },
  { path: '/admin/courses', icon: Video, label: 'Khóa Học & Bài Giảng' },
  { path: '/admin/smart-upload', icon: Upload, label: 'Tải đề thi mới' },
  { path: '/admin/scores', icon: BookOpen, label: 'Quản lý Điểm số' },
  { path: '/admin/exams', icon: FileText, label: 'Danh sách Đề thi' },
  { path: '/admin/library', icon: Database, label: 'Thư Viện Câu Hỏi' },
  { path: '/admin/classes', icon: Users, label: 'Lớp & Học Viên' },
  { path: '/admin/tools', icon: Wrench, label: 'Công cụ File & Video' },
];

const AdminLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [authStatus, setAuthStatus] = useState('checking'); // 'checking' | 'allowed' | 'denied' | 'network_error'
  const [verifiedUser, setVerifiedUser] = useState(null);
  const [desktopAlertOn, setDesktopAlertOn] = useState(
    () => getDesktopNotificationPermission() === 'granted' && isDesktopAlertEnabled()
  );

  useEffect(() => {
    let cancelled = false;
    const verifyAccess = async (force = false) => {
      const res = await verifySessionWithDatabase({
        allowedRoles: ['teacher', 'super_admin'],
        force,
      });
      if (cancelled) return;
      if (res.ok) {
        setVerifiedUser(res.user);
        setAuthStatus('allowed');
      } else if (res.reason === 'network_error') {
        setVerifiedUser(null);
        setAuthStatus('network_error');
      } else {
        setVerifiedUser(null);
        setAuthStatus('denied');
      }
    };

    verifyAccess(false);
    const syncRole = () => verifyAccess(true);
    const syncAlertPref = () =>
      setDesktopAlertOn(getDesktopNotificationPermission() === 'granted' && isDesktopAlertEnabled());
    window.addEventListener('onl-auth-updated', syncRole);
    window.addEventListener('storage', syncRole);
    window.addEventListener('onl-desktop-alert-pref-changed', syncAlertPref);
    return () => {
      cancelled = true;
      window.removeEventListener('onl-auth-updated', syncRole);
      window.removeEventListener('storage', syncRole);
      window.removeEventListener('onl-desktop-alert-pref-changed', syncAlertPref);
    };
  }, []);

  const handleToggleDesktopAlert = async () => {
    if (!isDesktopNotificationSupported()) {
      alert('Trình duyệt hiện tại không hỗ trợ thông báo đẩy lên máy tính.');
      return;
    }
    if (desktopAlertOn) {
      setDesktopAlertEnabled(false);
      setDesktopAlertOn(false);
      return;
    }
    const perm = await requestDesktopNotificationPermission();
    if (perm === 'granted') {
      setDesktopAlertOn(true);
      try {
        new window.Notification('🔔 Đã bật thông báo nộp bài Onl-Learning', {
          body: 'Khi học sinh nộp bài kiểm tra, thông báo sẽ hiện ngay lên màn hình máy tính của bạn!',
        });
      } catch {
        // ignore
      }
    } else if (perm === 'denied') {
      alert(
        'Bạn đã chặn quyền thông báo trên trình duyệt. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ web để Cho phép (Allow) thông báo nhé!'
      );
    }
  };

  const isActive = (path, exact = false) => {
    if (exact) return location.pathname === path;
    return location.pathname.startsWith(path);
  };

  const currentMenu =
    MENU_ITEMS.find((item) => isActive(item.path, item.exact)) || MENU_ITEMS[0];

  const handleGoHome = () => navigate('/');
  const closeMenu = () => setIsMobileMenuOpen(false);

  const teacherName = verifiedUser?.name || localStorage.getItem('user_name') || 'Giáo viên';
  const teacherRole = verifiedUser?.role === 'super_admin' ? 'Quản trị viên' : 'Giáo viên';

  if (authStatus === 'checking') {
    return (
      <div className="min-h-screen admin-ambient-bg flex flex-col items-center justify-center gap-3 p-6 text-[#008B8B]">
        <div className="w-10 h-10 rounded-full border-4 border-[#AFEEEE] border-t-[#008B8B] animate-spin" />
        <p className="text-sm font-bold">Đang xác thực quyền Giáo viên...</p>
      </div>
    );
  }

  if (authStatus !== 'allowed') {
    const currentRole = localStorage.getItem('user_role');
    const currentName = localStorage.getItem('user_name');
    const isNetErr = authStatus === 'network_error';
    return (
      <div className="min-h-screen admin-ambient-bg flex items-center justify-center p-6">
        <div className="ios-glass-panel rounded-3xl p-8 md:p-10 max-w-md w-full text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#AFEEEE]/60 text-[#008B8B] flex items-center justify-center mx-auto shadow-inner">
            <ShieldAlert size={34} />
          </div>
          <h1 className="text-2xl font-black text-[#255456]">
            {isNetErr ? 'Không thể kết nối xác thực' : 'Khu Vực Dành Riêng Cho Giáo Viên'}
          </h1>
          <p className="text-sm text-gray-600 leading-relaxed">
            {isNetErr
              ? 'Kết nối Internet đang bị gián đoạn nên chưa thể xác minh tài khoản Giáo viên. Vui lòng kiểm tra mạng và thử lại.'
              : currentRole === 'student'
              ? `Bạn đang đăng nhập bằng tài khoản Học sinh (${currentName || 'Học viên'}). Vui lòng đăng nhập bằng tài khoản Giáo viên hoặc Quản trị viên để tạo đề thi, quản lý lớp và đăng bài giảng.`
              : 'Vui lòng đăng nhập bằng tài khoản Giáo viên để truy cập Cổng Giáo Viên (tạo khóa học, bài giảng, đề thi và quản lý lớp học).'}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            {isNetErr ? (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-5 py-3 rounded-xl font-bold shadow-md transition-colors"
              >
                Thử kết nối lại
              </button>
            ) : (
              <Link
                to="/auth"
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-5 py-3 rounded-xl font-bold shadow-md transition-colors"
              >
                <LogIn size={17} /> Đăng nhập Giáo Viên
              </Link>
            )}
            <Link
              to="/"
              className="flex-1 inline-flex items-center justify-center ios-glass-btn text-[#255456] px-5 py-3 rounded-xl font-bold"
            >
              Về Trang Chủ
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen admin-ambient-bg overflow-hidden relative">
      {/* ========================================== */}
      {/* 1. THANH TOPBAR KÍNH MỜ CHO MOBILE         */}
      {/* ========================================== */}
      <div className="md:hidden fixed top-0 left-0 w-full ios-glass-panel z-40 px-3.5 py-2.5 flex justify-between items-center gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="w-10 h-10 rounded-xl ios-glass-btn flex items-center justify-center text-[#007575] shrink-0"
            title="Mở / đóng menu"
          >
            {isMobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <BrandLogo compact subtitle="Cổng Giáo Viên" />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <OnlineStatusWidget variant="topbar" />
          <NotificationBell showToastPopup={false} />
        </div>
      </div>

      {/* MÀN ĐEN MỜ (OVERLAY) BÊN NGOÀI MENU MOBILE */}
      {isMobileMenuOpen && (
        <div
          onClick={closeMenu}
          className="md:hidden fixed inset-0 bg-[#255456]/35 z-30 backdrop-blur-sm transition-opacity"
        />
      )}

      {/* ========================================== */}
      {/* 2. SIDEBAR KÍNH MỜ (HỖ TRỢ COLLAPSE VUÔNG) */}
      {/* ========================================== */}
      <aside
        className={`fixed md:relative inset-y-0 left-0 ios-glass-sidebar z-40 flex flex-col transition-all duration-300 ease-in-out
          ${isMobileMenuOpen ? 'translate-x-0 w-68' : '-translate-x-full md:translate-x-0'} 
          ${isCollapsed ? 'md:w-[84px]' : 'md:w-68'}
        `}
      >
        {/* LOGO + NÚT THU GỌN VUÔNG TO DỄ BẤM */}
        <div
          className={`h-20 flex items-center border-b border-[#AFEEEE]/60 px-3.5 transition-all ${
            isCollapsed ? 'justify-center' : 'justify-between gap-2'
          }`}
        >
          <Link to="/" className="min-w-0">
            <BrandLogo compact={isCollapsed} subtitle="Cổng Giáo Viên" />
          </Link>

          {!isCollapsed && (
            <button
              type="button"
              onClick={() => setIsCollapsed(true)}
              className="hidden md:flex w-10 h-10 rounded-xl bg-gradient-to-br from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] text-white items-center justify-center shadow-md border border-white/40 transition-all hover:scale-105 active:scale-95 shrink-0"
              title="Thu gọn thanh menu trái"
              aria-label="Thu gọn thanh menu trái"
            >
              <ChevronLeft size={21} strokeWidth={2.6} />
            </button>
          )}
        </div>

        {/* Nút mở rộng vuông to khi đang thu gọn */}
        {isCollapsed && (
          <div className="hidden md:flex justify-center pt-3 px-2">
            <button
              type="button"
              onClick={() => setIsCollapsed(false)}
              className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] text-white flex items-center justify-center shadow-md border border-white/50 transition-all hover:scale-105 active:scale-95"
              title="Mở rộng thanh menu trái"
              aria-label="Mở rộng thanh menu trái"
            >
              <ChevronRight size={22} strokeWidth={2.6} />
            </button>
          </div>
        )}

        {/* DANH SÁCH MENU */}
        <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto mt-16 md:mt-0 custom-scrollbar">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.path, item.exact);

            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={closeMenu}
                title={isCollapsed ? item.label : ''}
                className={`flex items-center p-3 rounded-2xl transition-all duration-200 group ${
                  active
                    ? 'bg-gradient-to-r from-[#008B8B]/15 via-[#48D1CC]/20 to-[#7FFFD4]/20 text-[#006D5B] font-black shadow-sm border border-[#48D1CC]/60 backdrop-blur-md'
                    : 'text-[#367588] hover:bg-white/75 hover:text-[#255456] font-semibold border border-transparent hover:border-white/80'
                } ${isCollapsed ? 'justify-center' : 'gap-3.5'}`}
              >
                <div
                  className={`p-1.5 rounded-xl transition-all shrink-0 ${
                    active
                      ? 'bg-[#008B8B] text-white shadow-sm'
                      : 'bg-[#F4FAFA]/80 text-[#008B8B] group-hover:bg-[#AFEEEE]/50'
                  }`}
                >
                  <Icon size={18} />
                </div>
                {!isCollapsed && (
                  <span className="whitespace-nowrap tracking-wide text-sm">{item.label}</span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* NÚT VỀ TRANG CHỦ DẠNG KÍNH MỜ */}
        <div className="p-3.5 border-t border-[#AFEEEE]/60">
          <button
            type="button"
            onClick={handleGoHome}
            title={isCollapsed ? 'Về Trang Chủ' : ''}
            className={`ios-glass-btn flex items-center p-3 w-full rounded-2xl text-[#007575] hover:text-[#006D5B] font-bold group ${
              isCollapsed ? 'justify-center' : 'gap-3.5'
            }`}
          >
            <LogOut size={19} className="shrink-0 group-hover:-translate-x-0.5 transition-transform" />
            {!isCollapsed && <span className="whitespace-nowrap text-sm">Về Trang Chủ</span>}
          </button>
        </div>
      </aside>

      {/* ========================================== */}
      {/* 3. KHU VỰC NỘI DUNG CHÍNH + TOPBAR + FOOTER */}
      {/* ========================================== */}
      <main className="flex-1 overflow-y-auto pt-20 md:pt-0 w-full transition-all duration-300 relative custom-scrollbar flex flex-col">
        {/* TOPBAR KÍNH MỜ IPHONE CHO DESKTOP (GHIM SỐ NGƯỜI TRUY CẬP NGAY ĐÂY) */}
        <header className="hidden md:flex sticky top-0 z-30 mx-4 lg:mx-7 mt-4 mb-2 px-4 py-2.5 rounded-2xl ios-glass-panel items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsCollapsed((v) => !v)}
              className="w-10 h-10 rounded-xl ios-glass-btn flex items-center justify-center text-[#007575] hover:text-[#006D5B] shrink-0"
              title={isCollapsed ? 'Mở rộng menu trái' : 'Thu gọn menu trái'}
              aria-label={isCollapsed ? 'Mở rộng menu trái' : 'Thu gọn menu trái'}
            >
              {isCollapsed ? (
                <ChevronRight size={21} strokeWidth={2.5} />
              ) : (
                <ChevronLeft size={21} strokeWidth={2.5} />
              )}
            </button>

            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F9EA0]">
                Cổng Giáo Viên Onl-Learning
              </p>
              <h1 className="text-base font-black text-[#255456] truncate">{currentMenu.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Nút theo dõi giờ kiểm tra trực tiếp */}
            <Link
              to="/admin/scores?tab=live"
              className="ios-glass-btn hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black text-red-600 hover:text-red-700"
              title="Mở bảng theo dõi giờ kiểm tra trực tiếp & thứ tự nộp bài"
            >
              <Radio size={14} className="animate-pulse" /> Giờ thi trực tiếp
            </Link>

            {/* Nút bật/tắt thông báo nộp bài ra màn hình máy tính */}
            <button
              type="button"
              onClick={handleToggleDesktopAlert}
              className={`ios-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                desktopAlertOn ? 'text-[#006D5B] border-[#20B2AA]/70' : 'text-[#5F9EA0]'
              }`}
              title={
                desktopAlertOn
                  ? 'Đang bật thông báo lên màn hình máy tính khi có học sinh nộp bài (Bấm để tắt)'
                  : 'Bấm để bật thông báo lên màn hình máy tính khi học sinh nộp bài'
              }
            >
              {desktopAlertOn ? (
                <>
                  <BellRing size={14} className="text-[#008B8B]" />
                  <span className="hidden lg:inline">TB máy: Bật</span>
                </>
              ) : (
                <>
                  <BellOff size={14} />
                  <span className="hidden lg:inline">Bật TB máy</span>
                </>
              )}
            </button>

            {/* Bộ đếm số người đang truy cập ghi đè ngay trên Topbar */}
            <OnlineStatusWidget variant="topbar" />

            <Link
              to="/"
              className="ios-glass-btn hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#007575]"
              title="Mở trang chủ học viên"
            >
              <ExternalLink size={14} /> Trang chủ
            </Link>

            <div className="ios-glass-btn flex items-center gap-2 px-3 py-1.5 rounded-xl">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#008B8B] to-[#20B2AA] text-white font-black text-xs flex items-center justify-center shrink-0">
                {teacherName.charAt(0).toUpperCase()}
              </div>
              <div className="leading-tight hidden xl:block">
                <div className="text-xs font-black text-[#255456] max-w-[140px] truncate">
                  {teacherName}
                </div>
                <div className="text-[10px] font-bold text-[#5F9EA0]">{teacherRole}</div>
              </div>
            </div>

            <NotificationBell />
          </div>
        </header>

        {/* KHUNG NỘI DUNG CHÍNH + FOOTER LIÊN HỆ & GIỚI THIỆU */}
        <div className="flex-1 px-4 lg:px-7 py-4 flex flex-col">
          {/* Đặt nền kính mờ ở lớp nền tách biệt để không bẫy position:fixed của các Modal bên trong */}
          <div className="relative flex-1 rounded-3xl flex flex-col">
            <div
              aria-hidden="true"
              className="absolute inset-0 ios-glass-panel rounded-3xl pointer-events-none"
            />
            <div className="relative p-4 sm:p-6 md:p-7 flex-1">
              <IosPageTransition scrollTopOnNavigate={false}>
                <Outlet />
              </IosPageTransition>
            </div>
          </div>

          {/* Footer Giới thiệu & Liên hệ đồng bộ như Trang Chủ */}
          <SiteFooter compact />
        </div>
      </main>

      {/* Bộ lắng nghe & thông báo nổi thời gian thực khi học sinh nộp bài */}
      <LiveExamMonitorToast />
    </div>
  );
};

export default AdminLayout;
