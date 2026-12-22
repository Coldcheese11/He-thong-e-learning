import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search, Filter, Star, BookOpen, Users, Clock,
  ChevronLeft, ChevronRight, Layers, Sparkles, X, School
} from 'lucide-react';
import {
  COURSE_CATEGORIES,
  COURSE_GRADES,
  getCourses,
  subscribePlatformStore,
} from '../data/platformStore';
import { fetchAllCoursesMerged } from '../utils/courseSync';

const ITEMS_PER_PAGE = 24; // 4 mục ngang x 6 hàng dọc tối đa

export default function Courses() {
  const [courses, setCourses] = useState(() => getCourses());
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedGrade, setSelectedGrade] = useState('Tất cả khối');
  const [minRating, setMinRating] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState('popular');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    let active = true;
    const syncCourses = async () => {
      const res = await fetchAllCoursesMerged();
      if (active) setCourses(res.courses);
    };
    syncCourses();
    const unsub = subscribePlatformStore(syncCourses);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Danh sách môn động (gộp cả danh mục mặc định + môn mới do SuperAdmin thêm)
  const categories = useMemo(() => {
    const baseIds = COURSE_CATEGORIES.map((c) => c.id);
    const extraSubjects = Array.from(new Set(courses.map((c) => c.subject)))
      .filter((s) => s && !baseIds.includes(s))
      .map((s) => ({ id: s, name: s }));
    return [...COURSE_CATEGORIES, ...extraSubjects];
  }, [courses]);

  const filteredCourses = useMemo(() => {
    const kw = searchTerm.trim().toLowerCase();
    const list = courses.filter((c) => {
      const matchCat = selectedCategory === 'all' || c.subject === selectedCategory;
      const matchGrade = selectedGrade === 'Tất cả khối' || c.grade === selectedGrade;
      const matchRating = Number(c.rating || 0) >= minRating;
      const matchKw =
        !kw ||
        c.title.toLowerCase().includes(kw) ||
        c.subject.toLowerCase().includes(kw) ||
        c.teacherName.toLowerCase().includes(kw) ||
        (c.schoolName || '').toLowerCase().includes(kw) ||
        (c.description || '').toLowerCase().includes(kw);
      return matchCat && matchGrade && matchRating && matchKw;
    });

    if (sortBy === 'rating') {
      return [...list].sort((a, b) => Number(b.rating) - Number(a.rating));
    }
    if (sortBy === 'free') {
      return [...list].sort((a, b) => Number(Boolean(b.isFree)) - Number(Boolean(a.isFree)));
    }
    return [...list].sort((a, b) => {
      const aLive = a.source === 'supabase' ? 1 : 0;
      const bLive = b.source === 'supabase' ? 1 : 0;
      if (aLive !== bLive) return bLive - aLive;
      return Number(b.studentsCount || 0) - Number(a.studentsCount || 0);
    });
  }, [courses, selectedCategory, selectedGrade, minRating, searchTerm, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredCourses.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);

  const pageCourses = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredCourses.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredCourses, safePage]);

  const goToPage = (page) => {
    const clamped = Math.max(1, Math.min(totalPages, page));
    setCurrentPage(clamped);
    const anchor = document.getElementById('courses-grid-top');
    if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const resetFilters = () => {
    setSelectedCategory('all');
    setSelectedGrade('Tất cả khối');
    setMinRating(0);
    setSearchTerm('');
    setSortBy('popular');
    setCurrentPage(1);
  };

  const countByCategory = (catId) => {
    if (catId === 'all') return courses.length;
    return courses.filter((c) => c.subject === catId).length;
  };

  return (
    <div className="space-y-8 pb-10">
      {/* ================================================================= */}
      {/* 1. BANNER TRANG KHÓA HỌC CÓ ẢNH NỀN ĐỒNG BỘ BẢNG MÀU TEAL/CYAN    */}
      {/* ================================================================= */}
      <section className="relative overflow-hidden border-b border-[#AFEEEE]/70">
        <img
          src="/images/hero-courses-bg.jpg"
          alt="Onl-Learning Courses Banner"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#255456]/92 via-[#007575]/82 to-[#367588]/65" />

        <div className="relative z-10 max-w-[1440px] mx-auto px-4 lg:px-6 py-12 md:py-16 text-white">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 bg-white/15 border border-[#7FFFD4]/45 text-[#7FFFD4] px-3.5 py-1 rounded-full text-xs font-bold">
              <Sparkles size={14} /> Hệ thống khóa học Onl-Learning
            </div>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight">
              Thư Viện Khóa Học Trực Tuyến Chuẩn Lộ Trình
            </h1>
            <p className="text-[#AFEEEE] text-sm md:text-base leading-relaxed">
              Hơn <strong>{courses.length} khóa học</strong> đầy đủ các môn từ lớp 10, 11, 12 đến luyện thi Đánh giá năng lực HSA, TSA, V-ACT — kèm video bài giảng, ảnh minh họa, link tham khảo và file tài liệu tải về trực tiếp.
            </p>
            {(localStorage.getItem('user_role') === 'teacher' ||
              localStorage.getItem('user_role') === 'super_admin') && (
              <div className="pt-1">
                <Link
                  to="/admin/courses"
                  className="inline-flex items-center gap-2 bg-[#7FFFD4] hover:bg-white text-[#255456] px-4 py-2 rounded-xl text-xs font-black shadow-md transition-colors"
                >
                  + Giáo viên đăng Khóa học & Bài giảng
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. BỐ CỤC CHÍNH: DANH MỤC GÓC TRÁI + TÌM KIẾM & LƯỚI 4x6 Ở GIỮA   */}
      {/* ================================================================= */}
      <div id="courses-grid-top" className="max-w-[1440px] mx-auto px-4 lg:px-6 scroll-mt-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* CỘT GÓC TRÁI: DANH MỤC KHÓA HỌC */}
          <aside className="lg:col-span-3 xl:col-span-2 bg-white rounded-2xl border border-[#AFEEEE] shadow-sm p-4 space-y-6 lg:sticky lg:top-24">
            <div>
              <h2 className="font-black text-[#255456] text-sm uppercase tracking-wider flex items-center gap-2 mb-3 pb-2 border-b border-[#AFEEEE]/60">
                <Layers size={16} className="text-[#008B8B]" /> Danh Mục Khóa Học
              </h2>
              <div className="space-y-1.5">
                {categories.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        setCurrentPage(1);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-left transition-all ${
                        active
                          ? 'bg-[#008B8B] text-white shadow-sm'
                          : 'text-[#255456] hover:bg-[#AFEEEE]/35 hover:text-[#007575]'
                      }`}
                    >
                      <span className="truncate">{cat.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] shrink-0 ${
                          active ? 'bg-white/20 text-white' : 'bg-[#F4FAFA] text-[#5F9EA0]'
                        }`}
                      >
                        {countByCategory(cat.id)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Lọc theo Khối lớp */}
            <div>
              <h3 className="font-black text-[#255456] text-xs uppercase tracking-wider mb-2.5">
                Lọc theo Khối / Kỳ thi
              </h3>
              <div className="space-y-1">
                {COURSE_GRADES.map((grade) => (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => {
                      setSelectedGrade(grade);
                      setCurrentPage(1);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
                      selectedGrade === grade
                        ? 'bg-[#AFEEEE]/55 text-[#007575]'
                        : 'text-gray-600 hover:bg-[#F4FAFA]'
                    }`}
                  >
                    {grade}
                  </button>
                ))}
              </div>
            </div>

            {/* Lọc theo Đánh giá sao */}
            <div>
              <h3 className="font-black text-[#255456] text-xs uppercase tracking-wider mb-2.5">
                Đánh giá từ
              </h3>
              <div className="space-y-1">
                {[0, 4.5, 4.8, 4.9].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setMinRating(r);
                      setCurrentPage(1);
                    }}
                    className={`w-full flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
                      minRating === r
                        ? 'bg-[#AFEEEE]/55 text-[#007575]'
                        : 'text-gray-600 hover:bg-[#F4FAFA]'
                    }`}
                  >
                    <Star size={13} className="text-amber-400 fill-amber-400" />
                    <span>{r === 0 ? 'Mọi đánh giá' : `Từ ${r} sao trở lên`}</span>
                  </button>
                ))}
              </div>
            </div>
          </aside>

          {/* CỘT GIỮA + PHẢI: THANH TÌM KIẾM + LƯỚI 4 CỘT x 6 HÀNG + PHÂN TRANG */}
          <div className="lg:col-span-9 xl:col-span-10 space-y-6">
            {/* THANH TÌM KIẾM & LỌC MÔN ĐẦY ĐỦ Ở GIỮA TRANG */}
            <div className="bg-white rounded-2xl border border-[#AFEEEE] shadow-sm p-4 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-5 relative">
                  <Search size={18} className="absolute left-3.5 top-3.5 text-[#5F9EA0]" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Tìm tên khóa học, chuyên đề hoặc tên giáo viên..."
                    className="w-full pl-10 pr-4 py-2.5 bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none"
                  />
                </div>

                <div className="md:col-span-3 relative">
                  <Filter size={16} className="absolute left-3 top-3.5 text-[#5F9EA0]" />
                  <select
                    value={selectedCategory}
                    onChange={(e) => {
                      setSelectedCategory(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full pl-9 pr-3 py-2.5 bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl text-sm font-semibold text-[#255456] focus:border-[#008B8B] outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    value={selectedGrade}
                    onChange={(e) => {
                      setSelectedGrade(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full px-3 py-2.5 bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl text-sm font-semibold text-[#255456] focus:border-[#008B8B] outline-none"
                  >
                    {COURSE_GRADES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <select
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="w-full px-3 py-2.5 bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl text-sm font-semibold text-[#255456] focus:border-[#008B8B] outline-none"
                  >
                    <option value="popular">Phổ biến nhất</option>
                    <option value="rating">Đánh giá cao nhất</option>
                    <option value="free">Ưu tiên Miễn phí</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 pt-1">
                <span>
                  Tìm thấy <strong className="text-[#008B8B]">{filteredCourses.length}</strong> khóa học • Trang{' '}
                  <strong className="text-[#255456]">
                    {safePage}/{totalPages}
                  </strong>{' '}
                  (Tối đa 24 khóa/trang: 4 ngang × 6 dọc)
                </span>
                {(selectedCategory !== 'all' || selectedGrade !== 'Tất cả khối' || minRating > 0 || searchTerm) && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 text-[#008B8B] hover:text-red-500 font-bold"
                  >
                    <X size={14} /> Xóa bộ lọc
                  </button>
                )}
              </div>
            </div>

            {/* LƯỚI KHÓA HỌC: MỖI HÀNG NGANG 4 MỤC, TỐI ĐA 6 HÀNG DỌC (24 MỤC / TRANG) */}
            {pageCourses.length === 0 ? (
              <div className="bg-white rounded-3xl border border-dashed border-[#5F9EA0]/50 p-16 text-center space-y-3">
                <BookOpen size={48} className="mx-auto text-[#5F9EA0]/50" />
                <h3 className="text-lg font-bold text-[#255456]">Không tìm thấy khóa học phù hợp</h3>
                <p className="text-sm text-gray-500">Hãy thử thay đổi từ khóa hoặc chọn lại bộ lọc môn học.</p>
                <button
                  onClick={resetFilters}
                  className="bg-[#008B8B] text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-[#006D5B]"
                >
                  Xem toàn bộ khóa học
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {pageCourses.map((course) => {
                  const fullStars = Math.round(Number(course.rating || 5));
                  return (
                    <Link
                      key={course.id}
                      to={`/courses/${course.id}`}
                      className="group bg-white rounded-2xl border border-[#AFEEEE]/85 shadow-sm hover:shadow-xl hover:border-[#008B8B] transition-all overflow-hidden flex flex-col h-full"
                    >
                      {/* Ảnh bìa chi tiết khóa học */}
                      <div className="relative h-36 bg-[#255456] overflow-hidden shrink-0">
                        <img
                          src={course.cover}
                          alt={course.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <span className="absolute top-2.5 left-2.5 bg-[#255456]/90 text-[#7FFFD4] text-[10px] font-extrabold px-2.5 py-1 rounded-lg backdrop-blur-sm">
                          {course.subject}
                        </span>
                        <span
                          className={`absolute top-2.5 right-2.5 text-[10px] font-black px-2.5 py-1 rounded-lg shadow-sm ${
                            course.isFree ? 'bg-[#7FFFD4] text-[#255456]' : 'bg-[#006D5B] text-white'
                          }`}
                        >
                          {course.price}
                        </span>
                        <span className="absolute bottom-2 left-2.5 bg-black/50 text-white text-[10px] font-bold px-2 py-0.5 rounded">
                          {course.grade}
                        </span>
                      </div>

                      {/* Nội dung thẻ khóa học */}
                      <div className="p-4 flex-1 flex flex-col">
                        <h3 className="font-bold text-[#255456] text-sm leading-snug line-clamp-2 group-hover:text-[#008B8B] transition-colors mb-2 min-h-[40px]">
                          {course.title}
                        </h3>

                        {/* Người đăng khóa học & Trường */}
                        <div className="flex items-center gap-2 mb-2">
                          <img
                            src={course.teacherAvatar || '/images/teacher-1.jpg'}
                            alt={course.teacherName}
                            className="w-6 h-6 rounded-full object-cover object-top border border-[#48D1CC]"
                          />
                          <span className="text-xs font-semibold text-[#367588] truncate">
                            {course.teacherName}
                          </span>
                        </div>
                        {course.schoolName && (
                          <div className="mb-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#007575] bg-[#E8F8F8] border border-[#AFEEEE] px-2 py-0.5 rounded-lg max-w-full truncate">
                            <School size={11} className="shrink-0" />
                            <span className="truncate">{course.schoolName}</span>
                          </div>
                        )}

                        {/* Đánh giá 1–5 sao */}
                        <div className="flex items-center gap-1 mb-3">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                size={13}
                                className={
                                  s <= fullStars ? 'text-amber-400 fill-amber-400' : 'text-gray-200'
                                }
                              />
                            ))}
                          </div>
                          <span className="text-xs font-black text-[#255456] ml-1">
                            {Number(course.rating).toFixed(1)}
                          </span>
                          <span className="text-[11px] text-gray-400">({course.ratingCount || 0})</span>
                        </div>

                        {/* Thông số chi tiết */}
                        <div className="mt-auto pt-3 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500 font-medium">
                          <span className="flex items-center gap-1">
                            <Clock size={12} className="text-[#5F9EA0]" /> {course.lessonsCount} bài
                          </span>
                          <span className="flex items-center gap-1">
                            <Users size={12} className="text-[#5F9EA0]" /> {(course.studentsCount || 0).toLocaleString('vi-VN')}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            {/* PHÂN TRANG SỐ 1, 2, 3... */}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-4">
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => goToPage(safePage - 1)}
                  className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl border border-[#AFEEEE] bg-white text-[#255456] font-bold text-sm hover:bg-[#AFEEEE]/35 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft size={16} /> Trước
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => goToPage(pageNum)}
                    className={`w-10 h-10 rounded-xl font-black text-sm border transition-all ${
                      pageNum === safePage
                        ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-md scale-105'
                        : 'bg-white text-[#255456] border-[#AFEEEE] hover:border-[#00CED1] hover:bg-[#AFEEEE]/35'
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={safePage === totalPages}
                  onClick={() => goToPage(safePage + 1)}
                  className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl border border-[#AFEEEE] bg-white text-[#255456] font-bold text-sm hover:bg-[#AFEEEE]/35 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Sau <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
