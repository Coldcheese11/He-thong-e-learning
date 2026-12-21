import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  UploadCloud,
  Users,
  Database,
  Video,
  Award,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { supabase } from '../supabaseClient';

export default function Admin() {
  const [userName] = useState(() => localStorage.getItem('user_name') || 'Giáo viên');
  const [stats, setStats] = useState({
    exams: 0,
    questions: 0,
    classes: 0,
    attempts: 0,
    lessons: 0,
  });

  useEffect(() => {
    const fetchStats = async () => {
      const teacherId = localStorage.getItem('user_id');
      const [examRes, qRes, attemptRes, classRes, lessonRes] = await Promise.all([
        supabase.from('exams').select('*', { count: 'exact', head: true }),
        supabase.from('question_bank').select('*', { count: 'exact', head: true }),
        supabase.from('student_attempts').select('*', { count: 'exact', head: true }),
        teacherId
          ? supabase.from('classes').select('*', { count: 'exact', head: true }).eq('teacher_id', teacherId)
          : supabase.from('classes').select('*', { count: 'exact', head: true }),
        supabase.from('course_lessons').select('*', { count: 'exact', head: true }),
      ]);

      setStats({
        exams: examRes.count || 0,
        questions: qRes.count || 0,
        attempts: attemptRes.count || 0,
        classes: classRes.count || 0,
        lessons: lessonRes.error ? 0 : lessonRes.count || 0,
      });
    };
    fetchStats();
  }, []);

  const cards = [
    {
      to: '/admin/courses',
      icon: Video,
      title: 'Khóa Học & Bài Giảng',
      desc: `Đăng/sửa khóa học và bài giảng kèm Video, ảnh, link & file (${stats.lessons} bài đã đồng bộ).`,
      badge: `${stats.lessons} bài giảng`,
      accent: 'from-[#008B8B] to-[#20B2AA]',
    },
    {
      to: '/admin/exams',
      icon: FileText,
      title: 'Quản lý Đề Thi',
      desc: `Sắp xếp thư mục đề, cài lịch mở/đóng đề, chỉnh sửa câu hỏi & giao bài cho lớp (${stats.exams} đề thi).`,
      badge: `${stats.exams} đề thi`,
      accent: 'from-[#007575] to-[#00CED1]',
    },
    {
      to: '/admin/classes',
      icon: Users,
      title: 'Lớp & Học Viên',
      desc: `Tạo mã lớp, mã QR mời vào lớp, thư mục tài liệu & theo dõi sĩ số (${stats.classes} lớp học).`,
      badge: `${stats.classes} lớp học`,
      accent: 'from-[#006D5B] to-[#20B2AA]',
    },
    {
      to: '/admin/scores',
      icon: Award,
      title: 'Quản lý Điểm Số',
      desc: `Bấm vào từng đề đã giao để xem tổng kết đầy đủ học sinh, lớp, môn, giờ làm & xuất Excel (${stats.attempts} lượt nộp).`,
      badge: `${stats.attempts} lượt nộp`,
      accent: 'from-[#255456] to-[#367588]',
    },
    {
      to: '/admin/library',
      icon: Database,
      title: 'Thư Viện Câu Hỏi',
      desc: `Gom gọn câu hỏi theo thư mục / bộ đề / người đăng, xem thử và sao chép Kho đề cộng đồng (${stats.questions} câu).`,
      badge: `${stats.questions} câu hỏi`,
      accent: 'from-[#006D5B] to-[#48D1CC]',
    },
    {
      to: '/admin/smart-upload',
      icon: UploadCloud,
      title: 'Tải & Bóc Tách Đề',
      desc: 'Tải file PDF, Word (.docx), LaTeX (.tex), tự động quét TikZ và cài đặt giờ mở–đóng đề.',
      badge: 'AI / LaTeX',
      accent: 'from-[#008B8B] to-[#367588]',
    },
  ];

  return (
    <div className="space-y-7 pb-4">
      {/* HERO BANNER NỀN ẢNH + NÚT KÍNH MỜ IPHONE */}
      <div className="relative rounded-3xl overflow-hidden shadow-xl border border-white/60">
        <img
          src="/images/hero-home-bg.jpg"
          alt="Onl-Learning Teacher Studio"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#255456]/92 via-[#007575]/86 to-[#20B2AA]/78" />
        <div className="absolute -top-24 -right-16 w-72 h-72 rounded-full bg-[#7FFFD4]/25 blur-3xl pointer-events-none" />

        <div className="relative z-10 p-7 md:p-10 text-white space-y-6">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-md border border-white/25 text-[#7FFFD4] text-xs font-black px-3 py-1 rounded-full">
                <Sparkles size={13} /> Không gian làm việc Giáo Viên chuyên nghiệp
              </span>
              <h1 className="text-2xl md:text-3xl font-black tracking-tight">
                Xin chào, {userName}! 👋
              </h1>
              <p className="text-[#AFEEEE] text-sm md:text-base leading-relaxed">
                Quản lý trọn vẹn khóa học, bài giảng, kho đề thi, mã QR lớp học và tổng kết điểm chi tiết của học sinh tại một nơi duy nhất.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/admin/courses"
                className="bg-[#7FFFD4]/95 hover:bg-white text-[#255456] backdrop-blur-md px-5 py-3 rounded-2xl font-black text-sm shadow-lg flex items-center gap-2 whitespace-nowrap transition-all hover:-translate-y-0.5"
              >
                <Video size={18} /> Đăng Bài Giảng
              </Link>
              <Link
                to="/admin/smart-upload"
                className="ios-glass-btn-dark text-white px-5 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 whitespace-nowrap"
              >
                <UploadCloud size={18} /> Tạo Đề Thi Mới
              </Link>
            </div>
          </div>

          {/* Hàng chỉ số nhanh kính mờ */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
            {[
              { label: 'Lớp học', value: stats.classes },
              { label: 'Đề thi', value: stats.exams },
              { label: 'Câu hỏi kho', value: stats.questions },
              { label: 'Lượt nộp bài', value: stats.attempts },
              { label: 'Bài giảng', value: stats.lessons },
            ].map((item) => (
              <div
                key={item.label}
                className="bg-white/14 backdrop-blur-md border border-white/25 rounded-2xl px-4 py-3"
              >
                <div className="text-2xl font-black text-white leading-none">{item.value}</div>
                <div className="text-xs text-[#AFEEEE] font-semibold mt-1">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 6 KHU VỰC CHỨC NĂNG CHÍNH DẠNG KÍNH MỜ */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.to}
              to={card.to}
              className="bg-white/80 backdrop-blur-xl p-6 rounded-3xl border border-white/90 ring-1 ring-[#AFEEEE]/80 shadow-sm hover:shadow-xl hover:ring-[#008B8B]/60 hover:-translate-y-1 transition-all group relative overflow-hidden flex flex-col justify-between gap-4"
            >
              <div className="absolute -right-5 -top-5 opacity-[0.06] text-[#008B8B] group-hover:scale-110 transition-transform pointer-events-none">
                <Icon size={120} />
              </div>

              <div className="space-y-3 relative z-10">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`bg-gradient-to-br ${card.accent} w-13 h-13 rounded-2xl flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform`}
                  >
                    <Icon size={25} />
                  </div>
                  <span className="text-[11px] font-black text-[#007575] bg-[#AFEEEE]/45 px-3 py-1 rounded-full border border-white/80">
                    {card.badge}
                  </span>
                </div>

                <h3 className="text-lg font-black text-[#255456] group-hover:text-[#008B8B] transition-colors">
                  {card.title}
                </h3>
                <p className="text-sm text-gray-600 leading-relaxed">{card.desc}</p>
              </div>

              <div className="relative z-10 flex items-center gap-1.5 text-xs font-black text-[#008B8B] pt-1">
                <span>Mở phân hệ</span>
                <ArrowRight
                  size={14}
                  className="group-hover:translate-x-1 transition-transform"
                />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
