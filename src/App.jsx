import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import 'katex/dist/katex.min.css';
import OnlineStatusWidget from './components/OnlineStatusWidget';
import {
  applySiteTheme,
  getStoredSiteTheme,
  loadAndApplySiteThemeFromSupabase,
} from './utils/siteTheme';

// Layout chung cho toàn bộ cổng Onl-Learning (Navbar 1 dòng + Footer)
import MainLayout from './layouts/MainLayout';
// Layout chung cho khu vực Giáo viên
import AdminLayout from './layouts/AdminLayout';

// Các trang cổng Onl-Learning tách biệt rõ ràng
import Home from './pages/Home';
import TeacherDetail from './pages/TeacherDetail';
import Courses from './pages/Courses';
import CourseDetail from './pages/CourseDetail';
import PracticeExams from './pages/PracticeExams';
import MyClasses from './pages/MyClasses';
import Community from './pages/Community';
import Profile from './pages/Profile';
import Auth from './pages/Auth';
import JoinClass from './pages/JoinClass';

// Phòng thi, kết quả, bảng tin lớp
import Quiz from './pages/Quiz';
import Result from './pages/Result';
import Classroom from './pages/Classroom';

// Cổng Quản trị tối cao (chỉ SuperAdmin)
import SuperAdmin from './pages/SuperAdmin';

// Khu vực Giáo viên
import Admin from './pages/Admin';
import AdminCourses from './pages/AdminCourses';
import AdminExams from './pages/AdminExams';
import SmartUpload from './pages/SmartUpload';
import AdminScoreBoard from './pages/AdminScoreBoard';
import AdminLibrary from './pages/AdminLibrary';
import AdminClasses from './pages/AdminClasses';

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
      <PresenceOverlay />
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
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
