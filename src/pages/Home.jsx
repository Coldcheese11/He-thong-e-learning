import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Star, Users, BookOpen, Award, Play, MessageSquare,
  GraduationCap, Sparkles, Search, ChevronRight, FileText
} from 'lucide-react';
import { getTeachers, getCourses, subscribePlatformStore } from '../data/platformStore';
import { fetchAllCoursesMerged, fetchAllLessons } from '../utils/courseSync';
import { supabase } from '../supabaseClient';

export default function Home() {
  const [teachers, setTeachers] = useState(() => getTeachers());
  const [courses, setCourses] = useState(() => getCourses());
  const [liveLessonCountByTeacher, setLiveLessonCountByTeacher] = useState({});
  const [liveReviewStatsByTeacher, setLiveReviewStatsByTeacher] = useState({});
  const [selectedSubject, setSelectedSubject] = useState('all');
  const [searchTeacher, setSearchTeacher] = useState('');

  useEffect(() => {
    let active = true;
    const syncHomeData = async () => {
      const localTeachers = getTeachers();
      const [courseRes, lessonRes, revRes] = await Promise.all([
        fetchAllCoursesMerged(),
        fetchAllLessons(),
        supabase.from('teacher_reviews').select('teacher_id, rating'),
      ]);

      if (!active) return;
      setTeachers(localTeachers);
      setCourses(courseRes.courses);

      const lessonCounts = {};
      for (const l of lessonRes.lessons || []) {
        if (l.teacher_id) {
          lessonCounts[l.teacher_id] = (lessonCounts[l.teacher_id] || 0) + 1;
        }
      }
      setLiveLessonCountByTeacher(lessonCounts);

      if (!revRes.error && Array.isArray(revRes.data)) {
        const revStats = {};
        for (const r of revRes.data) {
          const tid = String(r.teacher_id);
          if (!revStats[tid]) revStats[tid] = { count: 0, sum: 0 };
          revStats[tid].count += 1;
          revStats[tid].sum += Number(r.rating || 5);
        }
        setLiveReviewStatsByTeacher(revStats);
      }
    };

    syncHomeData();
    const unsub = subscribePlatformStore(syncHomeData);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const subjectTabs = ['all', ...Array.from(new Set(teachers.map((t) => t.subject)))];

  const filteredTeachers = teachers.filter((t) => {
    const matchSub = selectedSubject === 'all' || t.subject === selectedSubject;
    const kw = searchTeacher.trim().toLowerCase();
    const matchSearch =
      !kw ||
      t.name.toLowerCase().includes(kw) ||
      t.subject.toLowerCase().includes(kw) ||
      t.specialty.toLowerCase().includes(kw);
    return matchSub && matchSearch;
  });

  const featuredCourses = courses.slice(0, 4);

  return (
    <div className="space-y-14 pb-8">
      {/* ================================================================= */}
      {/* 1. HERO BANNER CÓ ẢNH NỀN CHUNG BẢNG MÀU TEAL / CYAN              */}
      {/* ================================================================= */}
      <section className="relative overflow-hidden border-b border-[#AFEEEE]/60">
        <img
          src="/images/hero-home-bg.jpg"
          alt="Onl-Learning Banner"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#255456]/92 via-[#007575]/80 to-[#20B2AA]/55" />

        <div className="relative z-10 max-w-[1400px] mx-auto px-6 py-16 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 text-white space-y-6">
            <div className="inline-flex items-center gap-2 bg-white/15 border border-[#7FFFD4]/45 text-[#7FFFD4] px-4 py-1.5 rounded-full text-xs md:text-sm font-bold backdrop-blur-sm">
              <Sparkles size={15} /> Nền tảng học trực tuyến & luyện thi chuẩn 2026
            </div>

            <h1 className="text-3xl sm:text-5xl font-black leading-tight tracking-tight">
              Học cùng đội ngũ <span className="text-[#7FFFD4]">Giáo Viên Hàng Đầu</span> tại Onl-Learning
            </h1>

            <p className="text-[#AFEEEE] text-base md:text-lg max-w-2xl leading-relaxed">
              Khám phá hồ sơ chuyên môn từng giáo viên, xem bài giảng độc quyền, tham gia khóa học theo lộ trình, luyện đề thi chấm điểm tự động và trao đổi trực tiếp trong cộng đồng học tập.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/courses"
                className="inline-flex items-center gap-2 bg-[#7FFFD4] hover:bg-[#40E0D0] text-[#255456] px-6 py-3.5 rounded-xl font-black text-sm md:text-base shadow-lg transition-all whitespace-nowrap"
              >
                <BookOpen size={18} /> Khám phá Khóa Học
              </Link>
              <Link
                to="/exams"
                className="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 border border-white/30 text-white px-6 py-3.5 rounded-xl font-bold text-sm md:text-base backdrop-blur-sm transition-all whitespace-nowrap"
              >
                <Play size={18} fill="currentColor" /> Vào Luyện Đề Ngay
              </Link>
              <Link
                to="/community"
                className="inline-flex items-center gap-2 bg-[#006D5B]/80 hover:bg-[#255456] border border-[#48D1CC]/40 text-white px-5 py-3.5 rounded-xl font-bold text-sm md:text-base transition-all whitespace-nowrap"
              >
                <MessageSquare size={18} /> Cộng Đồng Hỏi Đáp
              </Link>
            </div>
          </div>

          {/* Bảng thông số nổi bật bên phải Hero */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl p-5 text-white">
              <GraduationCap className="text-[#7FFFD4] mb-2" size={28} />
              <p className="text-3xl font-black">{teachers.length}+</p>
              <p className="text-xs text-[#AFEEEE] font-semibold mt-1">Giáo viên chuyên môn cao</p>
            </div>
            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl p-5 text-white">
              <BookOpen className="text-[#7FFFD4] mb-2" size={28} />
              <p className="text-3xl font-black">{courses.length}+</p>
              <p className="text-xs text-[#AFEEEE] font-semibold mt-1">Khóa học bài bản mọi môn</p>
            </div>
            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl p-5 text-white">
              <Users className="text-[#7FFFD4] mb-2" size={28} />
              <p className="text-3xl font-black">80K+</p>
              <p className="text-xs text-[#AFEEEE] font-semibold mt-1">Học sinh đang theo học</p>
            </div>
            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl p-5 text-white">
              <Award className="text-[#7FFFD4] mb-2" size={28} />
              <p className="text-3xl font-black">4.9/5</p>
              <p className="text-xs text-[#AFEEEE] font-semibold mt-1">Đánh giá hài lòng từ học viên</p>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. ĐỘI NGŨ GIÁO VIÊN & CHUYÊN MÔN (BẤM VÀO XEM ĐÁNH GIÁ & BÀI GIẢNG) */}
      {/* ================================================================= */}
      <section className="max-w-[1400px] mx-auto px-4 lg:px-6 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <span className="inline-block text-xs font-extrabold uppercase tracking-wider text-[#008B8B] bg-[#AFEEEE]/50 px-3 py-1 rounded-full mb-2">
              Đội ngũ giảng dạy Onl-Learning
            </span>
            <h2 className="text-2xl md:text-3xl font-black text-[#255456]">
              Giới thiệu Giáo Viên & Chuyên Môn
            </h2>
            <p className="text-gray-500 mt-1 text-sm md:text-base">
              Nhấn vào từng giáo viên để xem hồ sơ chi tiết, bình luận đánh giá và theo dõi mục bài giảng riêng.
            </p>
          </div>

          <div className="relative w-full lg:w-80">
            <Search size={18} className="absolute left-3.5 top-3.5 text-[#5F9EA0]" />
            <input
              type="text"
              value={searchTeacher}
              onChange={(e) => setSearchTeacher(e.target.value)}
              placeholder="Tìm tên giáo viên hoặc chuyên môn..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none"
            />
          </div>
        </div>

        {/* Thanh lọc nhanh theo môn */}
        <div className="flex flex-wrap gap-2">
          {subjectTabs.map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => setSelectedSubject(sub)}
              className={`px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-all border ${
                selectedSubject === sub
                  ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-sm'
                  : 'bg-white text-[#255456] border-[#AFEEEE] hover:border-[#00CED1] hover:bg-[#AFEEEE]/30'
              }`}
            >
              {sub === 'all' ? 'Tất cả bộ môn' : sub}
            </button>
          ))}
        </div>

        {/* Lưới thẻ Giáo viên */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTeachers.map((teacher) => {
            const localRevs = teacher.reviews || [];
            const dbRevStat = liveReviewStatsByTeacher[teacher.id] || { count: 0, sum: 0 };
            const totalReviewsCount = localRevs.length + dbRevStat.count;
            const totalReviewsSum =
              localRevs.reduce((sum, r) => sum + Number(r.rating || 5), 0) + dbRevStat.sum;
            const avgRating =
              totalReviewsCount > 0
                ? (totalReviewsSum / totalReviewsCount).toFixed(1)
                : Number(teacher.rating || 4.9).toFixed(1);
            const totalLessonsCount =
              (teacher.lessons?.length || 0) + (liveLessonCountByTeacher[teacher.id] || 0);

            return (
              <Link
                key={teacher.id}
                to={`/teachers/${teacher.id}`}
                className="group bg-white rounded-3xl border border-[#AFEEEE]/80 shadow-sm hover:shadow-xl hover:border-[#008B8B] transition-all overflow-hidden flex flex-col"
              >
                {/* Ảnh đại diện giáo viên */}
                <div className="relative h-64 bg-gradient-to-br from-[#AFEEEE]/40 to-[#ADD8E6]/40 overflow-hidden">
                  <img
                    src={teacher.avatar}
                    alt={teacher.name}
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-4 left-4 bg-[#255456]/90 text-[#7FFFD4] text-xs font-extrabold px-3 py-1.5 rounded-full backdrop-blur-sm">
                    {teacher.subject}
                  </div>
                  <div className="absolute top-4 right-4 bg-white/95 text-[#255456] text-xs font-black px-2.5 py-1.5 rounded-full shadow flex items-center gap-1">
                    <Star size={14} className="text-amber-400 fill-amber-400" />
                    {avgRating}
                  </div>
                </div>

                {/* Thông tin chuyên môn */}
                <div className="p-6 flex-1 flex flex-col">
                  <p className="text-xs font-bold text-[#008B8B] uppercase tracking-wider mb-1">
                    {teacher.roleTitle}
                  </p>
                  <h3 className="text-xl font-black text-[#255456] group-hover:text-[#008B8B] transition-colors mb-2">
                    {teacher.name}
                  </h3>
                  <p className="text-sm text-gray-600 line-clamp-2 mb-4 flex-1">
                    <strong>Chuyên môn:</strong> {teacher.specialty}
                  </p>

                  <div className="grid grid-cols-3 gap-2 text-center bg-[#F4FAFA] rounded-2xl p-3 border border-[#AFEEEE]/60 mb-4 text-xs">
                    <div>
                      <p className="font-black text-[#007575]">{totalLessonsCount}</p>
                      <p className="text-gray-500">Bài giảng</p>
                    </div>
                    <div className="border-x border-[#AFEEEE]">
                      <p className="font-black text-[#007575]">{(teacher.studentsCount || 0).toLocaleString('vi-VN')}</p>
                      <p className="text-gray-500">Học viên</p>
                    </div>
                    <div>
                      <p className="font-black text-[#007575]">{totalReviewsCount}</p>
                      <p className="text-gray-500">Bình luận</p>
                    </div>
                  </div>

                  <div className="w-full py-3 rounded-xl bg-[#AFEEEE]/35 text-[#007575] font-bold text-sm group-hover:bg-[#008B8B] group-hover:text-white transition-all flex items-center justify-center gap-2">
                    Xem đánh giá & Bài giảng riêng <ChevronRight size={16} />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 3. KHÓA HỌC NỔI BẬT (DẪN SANG TRANG KHÓA HỌC ĐẦY ĐỦ)             */}
      {/* ================================================================= */}
      <section className="max-w-[1400px] mx-auto px-4 lg:px-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl md:text-3xl font-black text-[#255456]">Khóa Học Nổi Bật</h2>
            <p className="text-gray-500 text-sm md:text-base mt-1">
              Lộ trình bài bản kết hợp video bài giảng, tài liệu PDF và ngân hàng đề thi
            </p>
          </div>
          <Link
            to="/courses"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white font-bold text-sm shadow-sm transition-colors self-start sm:self-auto whitespace-nowrap"
          >
            Xem tất cả {courses.length} khóa học <ChevronRight size={16} />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {featuredCourses.map((course) => (
            <Link
              key={course.id}
              to={`/courses/${course.id}`}
              className="group bg-white rounded-2xl border border-[#AFEEEE]/80 shadow-sm hover:shadow-xl hover:border-[#00CED1] transition-all overflow-hidden flex flex-col"
            >
              <div className="relative h-40 overflow-hidden bg-[#255456]">
                <img
                  src={course.cover}
                  alt={course.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-3 left-3 bg-[#255456]/90 text-[#7FFFD4] text-[11px] font-bold px-2.5 py-1 rounded-lg">
                  {course.subject}
                </span>
                <span className="absolute top-3 right-3 bg-[#20B2AA] text-white text-[11px] font-black px-2.5 py-1 rounded-lg">
                  {course.price}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <h3 className="font-bold text-[#255456] text-sm leading-snug line-clamp-2 group-hover:text-[#008B8B] mb-3 flex-1">
                  {course.title}
                </h3>
                <div className="flex items-center justify-between text-xs text-gray-500 pt-3 border-t border-gray-100">
                  <span className="truncate font-semibold text-[#367588]">{course.teacherName}</span>
                  <span className="flex items-center gap-1 font-bold text-[#255456] shrink-0">
                    <Star size={13} className="text-amber-400 fill-amber-400" /> {course.rating}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 4. HỆ SINH THÁI CHỨC NĂNG (ĐIỀU HƯỚNG TÁCH BIỆT TỪNG TRANG)       */}
      {/* ================================================================= */}
      <section className="max-w-[1400px] mx-auto px-4 lg:px-6">
        <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#20B2AA] rounded-3xl p-8 md:p-10 text-white grid grid-cols-1 md:grid-cols-3 gap-6 shadow-xl">
          <Link
            to="/exams"
            className="bg-white/12 hover:bg-white/20 border border-white/20 rounded-2xl p-6 transition-all group"
          >
            <FileText className="text-[#7FFFD4] mb-3" size={30} />
            <h3 className="font-black text-lg mb-1.5">Phòng Luyện Đề Trực Tuyến</h3>
            <p className="text-xs text-[#AFEEEE] leading-relaxed">
              Nhập mã đề hoặc làm đề công khai có đếm ngược, chấm điểm tự động và xem lịch sử.
            </p>
          </Link>
          <Link
            to="/my-classes"
            className="bg-white/12 hover:bg-white/20 border border-white/20 rounded-2xl p-6 transition-all group"
          >
            <GraduationCap className="text-[#7FFFD4] mb-3" size={30} />
            <h3 className="font-black text-lg mb-1.5">Không Gian Lớp Học</h3>
            <p className="text-xs text-[#AFEEEE] leading-relaxed">
              Tham gia lớp bằng mã mời 6 ký tự, nhận bài tập từ giáo viên và nộp bài trực tiếp.
            </p>
          </Link>
          <Link
            to="/community"
            className="bg-white/12 hover:bg-white/20 border border-white/20 rounded-2xl p-6 transition-all group"
          >
            <MessageSquare className="text-[#7FFFD4] mb-3" size={30} />
            <h3 className="font-black text-lg mb-1.5">Cộng Đồng Thảo Luận</h3>
            <p className="text-xs text-[#AFEEEE] leading-relaxed">
              Đăng ảnh, đính kèm mọi loại tài liệu, chia sẻ, like và bình luận hỏi đáp cùng bạn bè & thầy cô.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
