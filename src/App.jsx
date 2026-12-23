import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import 'katex/dist/katex.min.css';
import OnlineStatusWidget from './components/OnlineStatusWidget';
import NetworkStatusBanner from './components/NetworkStatusBanner';
import {
  applySiteTheme,
  getStoredSiteTheme,
  loadAndApplySiteThemeFromSupabase,
} from './utils/siteTheme';

// Giữ MainLayout & Home tải tức thì để Trang Chủ mở nhanh nhất có thể
import MainLayout from './layouts/MainLayout';
import Home from './pages/Home';

// Tách code (Code-Splitting) tất cả các trang con & trang Giáo viên / Phòng thi
// Kèm cơ chế tự thử tải lại + làm mới trang an toàn khi vừa có bản deploy mới (không bao giờ trả undefined cho React.lazy)
const CHUNK_RELOAD_KEY = 'onl_chunk_reload_at';

function isChunkLoadError(err) {
  const msg = String(err?.message || err || '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Unable to preload CSS/i.test(msg) ||
    /Loading chunk [\w-]+ failed/i.test(msg) ||
    /Failed to load module script/i.test(msg)
  );
}

function lazyWithRetry(importer, label = 'trang') {
  return lazy(async () => {
    const tryImport = async () => {
      const mod = await importer();
      if (!mod || !mod.default) {
        throw new Error(`Không tìm thấy thành phần mặc định khi tải ${label}.`);
      }
      return mod;
    };

    try {
      return await tryImport();
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) {
        throw firstErr;
      }

      // Thử tải lại 1 lần sau 350ms phòng mạng chập chờn tức thời
      await new Promise((r) => setTimeout(r, 350));
      try {
        return await tryImport();
      } catch (secondErr) {
        if (isChunkLoadError(secondErr) && typeof window !== 'undefined') {
          try {
            const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
            if (Date.now() - lastReload > 15000) {
              sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
              const nextUrl = new URL(window.location.href);
              nextUrl.searchParams.set('_v', String(Date.now()));
              window.location.replace(nextUrl.toString());
              // Giữ Suspense ở trạng thái loading trong lúc trình duyệt điều hướng tải bản mới
              return await new Promise(() => {});
            }
          } catch {
            window.location.reload();
            return await new Promise(() => {});
          }
        }
        throw secondErr;
      }
    }
  });
}

const AdminLayout = lazyWithRetry(() => import('./layouts/AdminLayout'), 'Cổng Giáo Viên');
const TeacherDetail = lazyWithRetry(() => import('./pages/TeacherDetail'), 'Hồ sơ Giáo viên');
const Courses = lazyWithRetry(() => import('./pages/Courses'), 'Khóa học');
const CourseDetail = lazyWithRetry(() => import('./pages/CourseDetail'), 'Chi tiết Khóa học');
const PracticeExams = lazyWithRetry(() => import('./pages/PracticeExams'), 'Luyện đề');
const MyClasses = lazyWithRetry(() => import('./pages/MyClasses'), 'Lớp học');
const Community = lazyWithRetry(() => import('./pages/Community'), 'Cộng đồng');
const Profile = lazyWithRetry(() => import('./pages/Profile'), 'Hồ sơ cá nhân');
const Auth = lazyWithRetry(() => import('./pages/Auth'), 'Đăng nhập');
const JoinClass = lazyWithRetry(() => import('./pages/JoinClass'), 'Tham gia lớp');

const Quiz = lazyWithRetry(() => import('./pages/Quiz'), 'Phòng thi');
const Result = lazyWithRetry(() => import('./pages/Result'), 'Kết quả thi');
const Classroom = lazyWithRetry(() => import('./pages/Classroom'), 'Chi tiết Lớp học');

const SuperAdmin = lazyWithRetry(() => import('./pages/SuperAdmin'), 'Quản trị hệ thống');

const Admin = lazyWithRetry(() => import('./pages/Admin'), 'Dashboard Giáo viên');
const AdminCourses = lazyWithRetry(() => import('./pages/AdminCourses'), 'Quản lý Khóa học');
const AdminExams = lazyWithRetry(() => import('./pages/AdminExams'), 'Danh sách Đề thi');
const SmartUpload = lazyWithRetry(() => import('./pages/SmartUpload'), 'Đăng đề thi thông minh');
const AdminScoreBoard = lazyWithRetry(() => import('./pages/AdminScoreBoard'), 'Quản lý Điểm số');
const AdminLibrary = lazyWithRetry(() => import('./pages/AdminLibrary'), 'Thư viện Câu hỏi');
const AdminClasses = lazyWithRetry(() => import('./pages/AdminClasses'), 'Quản lý Lớp học');
const AdminTools = lazyWithRetry(() => import('./pages/AdminTools'), 'Công cụ Giáo viên');

function RouteLoader() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6 ios-page-enter">
      <div className="h-36 sm:h-44 rounded-3xl ios-shimmer border border-[#AFEEEE]/60" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="h-32 rounded-2xl ios-shimmer border border-[#AFEEEE]/50" />
        <div className="h-32 rounded-2xl ios-shimmer border border-[#AFEEEE]/50" />
        <div className="h-32 rounded-2xl ios-shimmer border border-[#AFEEEE]/50" />
      </div>
      <div className="flex items-center justify-center gap-2.5 pt-2 text-[#008B8B]">
        <div className="w-5 h-5 rounded-full border-2 border-[#AFEEEE] border-t-[#008B8B] animate-spin" />
        <span className="text-xs font-bold tracking-wide">Đang tải nội dung...</span>
      </div>
    </div>
  );
}

function PresenceOverlay() {
  const location = useLocation();
  // Ẩn bảng đếm online dạng nổi ở phòng thi và Cổng Giáo Viên (vì Cổng Giáo Viên đã ghim trực tiếp lên Topbar)
  if (location.pathname.startsWith('/quiz/') || location.pathname.startsWith('/admin')) {
    return null;
  }
  return <OnlineStatusWidget />;
}

function App() {
  useEffect(() => {
    // Tải giao diện & font chữ mới nhất do SuperAdmin cấu hình từ Supabase
    loadAndApplySiteThemeFromSupabase();

    // Đồng bộ tức thì nếu SuperAdmin đổi giao diện ở tab khác
    const handleStorage = (e) => {
      if (e.key === 'onl_learning_site_theme_v1') {
        applySiteTheme(getStoredSiteTheme());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return (
    <BrowserRouter>
      <NetworkStatusBanner />
      <PresenceOverlay />
      <Suspense fallback={<RouteLoader />}>
        <Routes>
          {/* --- CỔNG CHÍNH ONL-LEARNING (CÓ NAVBAR 1 HÀNG & FOOTER CHUYÊN NGHIỆP) --- */}
          <Route element={<MainLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/teachers/:id" element={<TeacherDetail />} />
            <Route path="/courses" element={<Courses />} />
            <Route path="/courses/:id" element={<CourseDetail />} />
            <Route path="/exams" element={<PracticeExams />} />
            <Route path="/dashboard" element={<PracticeExams />} />
            <Route path="/my-classes" element={<MyClasses />} />
            <Route path="/community" element={<Community />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/join/:inviteCode" element={<JoinClass />} />
            <Route path="*" element={<Home />} />
          </Route>

          {/* --- PHÒNG THI, KẾT QUẢ & LỚP HỌC CHI TIẾT --- */}
          <Route path="/quiz/:id" element={<Quiz />} />
          <Route path="/result" element={<Result />} />
          <Route path="/classroom/:id" element={<Classroom />} />

          {/* --- KHU VỰC QUYỀN LỰC NHẤT (CHỈ SUPER ADMIN) --- */}
          <Route path="/super-admin" element={<SuperAdmin />} />

          {/* --- KHU VỰC CỦA GIÁO VIÊN (Được bọc bởi AdminLayout) --- */}
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Admin />} />
            <Route path="courses" element={<AdminCourses />} />
            <Route path="exams" element={<AdminExams />} />
            <Route path="smart-upload" element={<SmartUpload />} />
            <Route path="scores" element={<AdminScoreBoard />} />
            <Route path="library" element={<AdminLibrary />} />
            <Route path="classes" element={<AdminClasses />} />
            <Route path="tools" element={<AdminTools />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
