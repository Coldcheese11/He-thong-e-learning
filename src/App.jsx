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
// Giúp học sinh không phải tải cả bộ thư viện nặng (BlockNote, Mantine, Mammoth, PDF Viewer, Prism...)
const AdminLayout = lazy(() => import('./layouts/AdminLayout'));
const TeacherDetail = lazy(() => import('./pages/TeacherDetail'));
const Courses = lazy(() => import('./pages/Courses'));
const CourseDetail = lazy(() => import('./pages/CourseDetail'));
const PracticeExams = lazy(() => import('./pages/PracticeExams'));
const MyClasses = lazy(() => import('./pages/MyClasses'));
const Community = lazy(() => import('./pages/Community'));
const Profile = lazy(() => import('./pages/Profile'));
const Auth = lazy(() => import('./pages/Auth'));
const JoinClass = lazy(() => import('./pages/JoinClass'));

const Quiz = lazy(() => import('./pages/Quiz'));
const Result = lazy(() => import('./pages/Result'));
const Classroom = lazy(() => import('./pages/Classroom'));

const SuperAdmin = lazy(() => import('./pages/SuperAdmin'));

const Admin = lazy(() => import('./pages/Admin'));
const AdminCourses = lazy(() => import('./pages/AdminCourses'));
const AdminExams = lazy(() => import('./pages/AdminExams'));
const SmartUpload = lazy(() => import('./pages/SmartUpload'));
const AdminScoreBoard = lazy(() => import('./pages/AdminScoreBoard'));
const AdminLibrary = lazy(() => import('./pages/AdminLibrary'));
const AdminClasses = lazy(() => import('./pages/AdminClasses'));
const AdminTools = lazy(() => import('./pages/AdminTools'));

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
