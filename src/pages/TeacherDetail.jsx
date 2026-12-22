import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Star,
  Award,
  BookOpen,
  Play,
  Clock,
  MessageSquare,
  Send,
  FileText,
  CheckCircle,
  Eye,
  Video,
  Image as ImageIcon,
  Link2,
  Paperclip,
  LogIn,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { getTeachers, saveTeachers, subscribePlatformStore } from '../data/platformStore';
import { fetchAllCoursesMerged, fetchLessonsForTeacher } from '../utils/courseSync';
import { formatVietnamDateTime } from '../utils/examGrading';
import LessonViewerModal from '../components/LessonViewerModal';

function readAuthUser() {
  const id = localStorage.getItem('user_id');
  if (!id) return null;
  return {
    id,
    name: localStorage.getItem('user_name') || 'Thành viên Onl-Learning',
    role: localStorage.getItem('user_role') || 'student',
  };
}

function makeLocalReviewId() {
  return `rev-${Date.now()}`;
}

export default function TeacherDetail() {
  const { id } = useParams();
  const [teachers, setTeachers] = useState(() => getTeachers());
  const [courses, setCourses] = useState([]);
  const [liveLessons, setLiveLessons] = useState([]);
  const [dbReviews, setDbReviews] = useState([]);
  const [activeTab, setActiveTab] = useState('lessons');
  const [activeLesson, setActiveLesson] = useState(null);

  // Tự động lấy đúng tài khoản đang đăng nhập khi gửi đánh giá
  const [authUser, setAuthUser] = useState(() => readAuthUser());
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewContent, setReviewContent] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const teacher = teachers.find((t) => t.id === id);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    let active = true;

    const loadAllForTeacher = async () => {
      const currentTeachers = getTeachers();
      const target = currentTeachers.find((t) => t.id === id);

      const [courseRes, lessonList] = await Promise.all([
        fetchAllCoursesMerged(),
        target ? fetchLessonsForTeacher(target.id, target.name) : Promise.resolve([]),
      ]);

      if (!active) return;
      setTeachers(currentTeachers);
      setCourses(courseRes.courses);
      setLiveLessons(lessonList);

      // Tải đánh giá từ bảng Supabase teacher_reviews (fallback êm nếu chưa chạy SQL)
      if (target) {
        const { data: revData, error: revErr } = await supabase
          .from('teacher_reviews')
          .select('*')
          .eq('teacher_id', target.id)
          .order('created_at', { ascending: false });

        if (active && !revErr && Array.isArray(revData)) {
          setDbReviews(
            revData.map((r) => ({
              id: r.id,
              author: r.author_name,
              rating: Number(r.rating || 5),
              content: r.content,
              createdAt: formatVietnamDateTime(r.created_at),
              source: 'supabase',
            }))
          );
        }
      }
    };

    loadAllForTeacher();
    const unsub = subscribePlatformStore(loadAllForTeacher);
    const onAuth = () => setAuthUser(readAuthUser());
    window.addEventListener('onl-auth-updated', onAuth);
    window.addEventListener('storage', onAuth);
    return () => {
      active = false;
      unsub();
      window.removeEventListener('onl-auth-updated', onAuth);
      window.removeEventListener('storage', onAuth);
    };
  }, [id]);

  if (!teacher) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center">
        <div className="bg-white rounded-3xl border border-[#AFEEEE] p-10 shadow-sm">
          <h2 className="text-2xl font-black text-[#255456] mb-3">Không tìm thấy hồ sơ giáo viên</h2>
          <Link
            to="/"
            className="inline-flex items-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-6 py-3 rounded-xl font-bold transition-colors"
          >
            <ArrowLeft size={18} /> Quay về Trang Chủ
          </Link>
        </div>
      </div>
    );
  }

  // Gộp bài giảng mới giáo viên đăng (Supabase/custom) lên trước + bài giảng mẫu có sẵn
  const seenLessonIds = new Set(liveLessons.map((l) => String(l.id)));
  const combinedLessons = [
    ...liveLessons,
    ...(teacher.lessons || []).filter((l) => !seenLessonIds.has(String(l.id))),
  ];

  const teacherCourses = courses.filter(
    (c) =>
      String(c.teacherId) === String(teacher.id) ||
      (c.teacherName && c.teacherName.trim().toLowerCase() === teacher.name.trim().toLowerCase())
  );

  // Gộp đánh giá Supabase + đánh giá mẫu cục bộ (khử trùng lặp theo id)
  const seenRevIds = new Set(dbReviews.map((r) => String(r.id)));
  const reviews = [
    ...dbReviews,
    ...(teacher.reviews || []).filter((r) => !seenRevIds.has(String(r.id))),
  ];

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + Number(r.rating || 5), 0) / reviews.length).toFixed(1)
      : Number(teacher.rating || 5).toFixed(1);

  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!authUser) {
      alert('Vui lòng đăng nhập tài khoản để gửi đánh giá & bình luận!');
      return;
    }
    if (!reviewContent.trim()) return;
    setSubmittingReview(true);

    const author = authUser.name.trim() || 'Thành viên Onl-Learning';
    const content = reviewContent.trim();

    try {
      // Thử lưu lên Supabase teacher_reviews trước để mọi thiết bị đều thấy
      const { data: inserted, error } = await supabase
        .from('teacher_reviews')
        .insert([
          {
            teacher_id: teacher.id,
            user_id: authUser.id,
            author_name: author,
            rating: reviewRating,
            content,
          },
        ])
        .select()
        .single();

      if (!error && inserted) {
        setDbReviews((prev) => [
          {
            id: inserted.id,
            author: inserted.author_name,
            rating: Number(inserted.rating || 5),
            content: inserted.content,
            createdAt: formatVietnamDateTime(inserted.created_at),
            source: 'supabase',
          },
          ...prev,
        ]);
        setReviewContent('');
        setReviewRating(5);
        setSubmittingReview(false);
        return;
      }
    } catch {
      // Fallback localStorage nếu bảng teacher_reviews chưa tạo
    }

    const newReview = {
      id: makeLocalReviewId(),
      author,
      rating: reviewRating,
      content,
      createdAt: new Date().toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }),
    };

    const updated = teachers.map((t) =>
      t.id === teacher.id
        ? {
            ...t,
            reviews: [newReview, ...(t.reviews || [])],
            rating: Number(
              (
                [newReview, ...(t.reviews || [])].reduce((s, item) => s + Number(item.rating), 0) /
                ((t.reviews || []).length + 1)
              ).toFixed(1)
            ),
          }
        : t
    );

    saveTeachers(updated);
    setTeachers(updated);
    setReviewContent('');
    setReviewRating(5);
    setSubmittingReview(false);
  };

  return (
    <div className="max-w-[1300px] mx-auto px-4 lg:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-bold text-[#367588] hover:text-[#008B8B] bg-white px-4 py-2 rounded-xl border border-[#AFEEEE] shadow-sm transition-colors"
        >
          <ArrowLeft size={16} /> Quay lại Đội ngũ Giáo viên
        </Link>
        {(localStorage.getItem('user_role') === 'teacher' ||
          localStorage.getItem('user_role') === 'super_admin') && (
          <Link
            to="/admin/courses"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#008B8B] bg-[#AFEEEE]/40 hover:bg-[#AFEEEE]/70 px-3.5 py-2 rounded-xl border border-[#48D1CC]/60 transition-colors"
          >
            + Giáo viên đăng / chỉnh sửa bài giảng
          </Link>
        )}
      </div>

      {/* ================================================================= */}
      {/* 1. HEADER HỒ SƠ GIÁO VIÊN                                         */}
      {/* ================================================================= */}
      <div className="bg-white rounded-3xl border border-[#AFEEEE] shadow-sm overflow-hidden">
        <div className="relative h-44 bg-gradient-to-r from-[#255456] via-[#007575] to-[#20B2AA]">
          <img
            src="/images/hero-home-bg.jpg"
            alt="Cover"
            className="w-full h-full object-cover opacity-35"
          />
        </div>

        <div className="px-6 md:px-10 pb-8 -mt-20 relative z-10">
          <div className="flex flex-col md:flex-row gap-6 items-start md:items-end">
            <img
              src={teacher.avatar}
              alt={teacher.name}
              className="w-36 h-36 md:w-44 md:h-44 rounded-3xl object-cover object-top border-4 border-white shadow-xl bg-white"
            />

            <div className="flex-1 pt-2">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="bg-[#008B8B] text-white text-xs font-extrabold px-3 py-1 rounded-full">
                  {teacher.subject}
                </span>
                <span className="bg-[#AFEEEE]/50 text-[#007575] text-xs font-bold px-3 py-1 rounded-full">
                  {teacher.experience}
                </span>
                <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-700 text-xs font-black px-3 py-1 rounded-full">
                  <Star size={13} className="fill-amber-400 text-amber-400" /> {avgRating} ({reviews.length} đánh giá)
                </span>
              </div>
              <h1 className="text-2xl md:text-4xl font-black text-[#255456]">{teacher.name}</h1>
              <p className="text-[#367588] font-bold mt-1">{teacher.roleTitle}</p>
            </div>

            <div className="flex gap-3 shrink-0">
              <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-2xl px-4 py-3 text-center">
                <p className="text-xl font-black text-[#008B8B]">{combinedLessons.length}</p>
                <p className="text-[11px] font-bold text-gray-500">Bài giảng</p>
              </div>
              <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-2xl px-4 py-3 text-center">
                <p className="text-xl font-black text-[#008B8B]">
                  {(teacher.studentsCount || 0).toLocaleString('vi-VN')}
                </p>
                <p className="text-[11px] font-bold text-gray-500">Học viên</p>
              </div>
            </div>
          </div>

          {/* Mô tả & Thành tích */}
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6 pt-6 border-t border-[#AFEEEE]/60">
            <div className="lg:col-span-2 space-y-3">
              <h2 className="text-lg font-black text-[#255456]">Giới thiệu & Chuyên môn giảng dạy</h2>
              <p className="text-gray-700 leading-relaxed text-sm md:text-base">{teacher.bio}</p>
              <div className="inline-block bg-[#AFEEEE]/30 border border-[#48D1CC]/50 rounded-xl px-4 py-2.5 text-sm text-[#255456]">
                <strong className="text-[#007575]">Thế mạnh chuyên môn:</strong> {teacher.specialty}
              </div>
            </div>

            <div className="bg-[#F4FAFA] rounded-2xl border border-[#AFEEEE]/70 p-5 space-y-3">
              <h3 className="font-black text-[#255456] flex items-center gap-2 text-sm uppercase tracking-wider">
                <Award size={18} className="text-[#008B8B]" /> Thành tích nổi bật
              </h3>
              <ul className="space-y-2.5 text-sm text-gray-700">
                {(teacher.achievements || []).map((ach, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle size={16} className="text-[#20B2AA] shrink-0 mt-0.5" />
                    <span>{ach}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* 2. CÁC TAB: BÀI GIẢNG RIÊNG | KHÓA HỌC | ĐÁNH GIÁ & BÌNH LUẬN     */}
      {/* ================================================================= */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setActiveTab('lessons')}
          className={`px-5 py-3 rounded-xl font-bold text-sm flex items-center gap-2 border transition-all whitespace-nowrap ${
            activeTab === 'lessons'
              ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-md'
              : 'bg-white text-[#255456] border-[#AFEEEE] hover:bg-[#AFEEEE]/30'
          }`}
        >
          <Play size={16} /> Bài Giảng Riêng ({combinedLessons.length})
        </button>
        <button
          onClick={() => setActiveTab('courses')}
          className={`px-5 py-3 rounded-xl font-bold text-sm flex items-center gap-2 border transition-all whitespace-nowrap ${
            activeTab === 'courses'
              ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-md'
              : 'bg-white text-[#255456] border-[#AFEEEE] hover:bg-[#AFEEEE]/30'
          }`}
        >
          <BookOpen size={16} /> Khóa Học Phụ Trách ({teacherCourses.length})
        </button>
        <button
          onClick={() => setActiveTab('reviews')}
          className={`px-5 py-3 rounded-xl font-bold text-sm flex items-center gap-2 border transition-all whitespace-nowrap ${
            activeTab === 'reviews'
              ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-md'
              : 'bg-white text-[#255456] border-[#AFEEEE] hover:bg-[#AFEEEE]/30'
          }`}
        >
          <MessageSquare size={16} /> Đánh Giá & Bình Luận ({reviews.length})
        </button>
      </div>

      {/* TAB 1: MỤC BÀI GIẢNG RIÊNG CỦA GIÁO VIÊN */}
      {activeTab === 'lessons' && (
        <div className="space-y-4">
          {combinedLessons.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#AFEEEE] p-10 text-center text-gray-500">
              Giáo viên đang cập nhật thêm bài giảng mới.
            </div>
          ) : (
            combinedLessons.map((lesson, idx) => (
              <div
                key={lesson.id}
                className="bg-white rounded-2xl border border-[#AFEEEE]/80 p-5 md:p-6 shadow-sm hover:border-[#008B8B] hover:shadow-md transition-all flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#008B8B] to-[#20B2AA] text-white font-black flex items-center justify-center shrink-0 shadow-sm">
                    {idx + 1}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="bg-[#AFEEEE]/50 text-[#007575] text-xs font-bold px-2.5 py-0.5 rounded-full">
                        {lesson.level || 'Chuyên đề'}
                      </span>
                      {lesson.source === 'supabase' && (
                        <span className="bg-[#7FFFD4]/40 text-[#006D5B] text-[11px] font-black px-2 py-0.5 rounded-full">
                          Mới đăng
                        </span>
                      )}
                      <span className="text-xs text-gray-500 flex items-center gap-1">
                        <Clock size={12} /> {lesson.duration}
                      </span>
                      <span className="text-xs text-gray-500 flex items-center gap-1">
                        <Eye size={12} /> {(lesson.views || 0).toLocaleString('vi-VN')} lượt xem
                      </span>
                    </div>
                    <h3 className="font-bold text-lg text-[#255456]">{lesson.title}</h3>
                    {lesson.summary && <p className="text-sm text-gray-600 mt-1">{lesson.summary}</p>}

                    {/* Dấu hiệu media đính kèm */}
                    <div className="flex flex-wrap gap-2 mt-2 text-xs font-bold text-[#367588]">
                      {lesson.video_url && (
                        <span className="inline-flex items-center gap-1 bg-[#F4FAFA] border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                          <Video size={12} /> Video bài giảng
                        </span>
                      )}
                      {lesson.image_urls?.length > 0 && (
                        <span className="inline-flex items-center gap-1 bg-[#F4FAFA] border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                          <ImageIcon size={12} /> {lesson.image_urls.length} ảnh minh họa
                        </span>
                      )}
                      {lesson.external_links?.length > 0 && (
                        <span className="inline-flex items-center gap-1 bg-[#F4FAFA] border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                          <Link2 size={12} /> {lesson.external_links.length} link tài liệu
                        </span>
                      )}
                      {lesson.attachments?.length > 0 ? (
                        <span className="inline-flex items-center gap-1 bg-[#F4FAFA] border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                          <Paperclip size={12} /> {lesson.attachments.length} file tải về
                        </span>
                      ) : lesson.documentName ? (
                        <span className="inline-flex items-center gap-1 text-[#367588]">
                          <FileText size={13} /> Tài liệu đính kèm: {lesson.documentName}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => setActiveLesson(lesson)}
                  className="bg-[#008B8B] hover:bg-[#006D5B] text-white px-6 py-3 rounded-xl font-bold text-sm flex items-center gap-2 shadow-sm shrink-0 w-full md:w-auto justify-center whitespace-nowrap transition-colors"
                >
                  <Play size={16} fill="currentColor" /> Xem Bài Giảng
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: KHÓA HỌC CỦA GIÁO VIÊN */}
      {activeTab === 'courses' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {teacherCourses.map((course) => (
            <Link
              key={course.id}
              to={`/courses/${course.id}`}
              className="group bg-white rounded-2xl border border-[#AFEEEE]/80 shadow-sm hover:shadow-lg hover:border-[#00CED1] overflow-hidden flex flex-col transition-all"
            >
              <div className="relative h-36 overflow-hidden">
                <img
                  src={course.cover}
                  alt={course.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <span className="absolute top-2.5 right-2.5 bg-[#006D5B] text-white text-[11px] font-bold px-2.5 py-1 rounded-lg">
                  {course.price}
                </span>
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <h3 className="font-bold text-[#255456] text-sm line-clamp-2 group-hover:text-[#008B8B] flex-1 mb-2">
                  {course.title}
                </h3>
                <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-100">
                  <span>{course.lessonsCount} bài giảng</span>
                  <span className="flex items-center gap-1 font-bold text-[#255456]">
                    <Star size={12} className="text-amber-400 fill-amber-400" /> {course.rating}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* TAB 3: ĐÁNH GIÁ & BÌNH LUẬN VÀO TỪNG GIÁO VIÊN */}
      {activeTab === 'reviews' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Form viết đánh giá & bình luận (dùng đúng tài khoản đang đăng nhập) */}
          {authUser ? (
            <form
              onSubmit={handleAddReview}
              className="lg:col-span-1 bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm h-fit space-y-4"
            >
              <h3 className="font-black text-lg text-[#255456]">Gửi đánh giá & bình luận</h3>
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F4FAFA] border border-[#AFEEEE]">
                <div className="w-9 h-9 rounded-full bg-[#008B8B] text-white font-black text-sm flex items-center justify-center shrink-0">
                  {authUser.name?.charAt(0)?.toUpperCase() || 'U'}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#5F9EA0]">Tài khoản đánh giá</p>
                  <p className="text-sm font-black text-[#255456] truncate">
                    {authUser.name}{' '}
                    <span className="text-[10px] font-bold text-[#008B8B]">
                      (
                      {authUser.role === 'teacher'
                        ? 'Giáo viên'
                        : authUser.role === 'super_admin'
                        ? 'Quản trị viên'
                        : 'Học sinh'}
                      )
                    </span>
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#255456] mb-1.5">
                  Chấm điểm giáo viên (1 – 5 sao)
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="p-1 transition-transform hover:scale-110"
                    >
                      <Star
                        size={26}
                        className={star <= reviewRating ? 'text-amber-400 fill-amber-400' : 'text-gray-300'}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-sm font-black text-[#008B8B]">{reviewRating}/5</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#255456] mb-1">Nội dung bình luận *</label>
                <textarea
                  rows="4"
                  required
                  value={reviewContent}
                  onChange={(e) => setReviewContent(e.target.value)}
                  placeholder="Chia sẻ cảm nhận về cách giảng dạy, tài liệu của thầy/cô..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#5F9EA0]/40 text-sm focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full bg-[#008B8B] hover:bg-[#006D5B] text-white py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition-colors"
              >
                <Send size={16} /> {submittingReview ? 'Đang gửi...' : 'Đăng Bình Luận'}
              </button>
            </form>
          ) : (
            <div className="lg:col-span-1 bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm h-fit space-y-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#AFEEEE]/45 text-[#008B8B] flex items-center justify-center mx-auto">
                <LogIn size={22} />
              </div>
              <h3 className="font-black text-base text-[#255456]">Đăng nhập để gửi đánh giá</h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                Hệ thống tự động ghi nhận đánh giá theo đúng tài khoản bạn đang đăng nhập để tránh giả mạo.
              </p>
              <Link
                to="/auth"
                className="w-full inline-flex items-center justify-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white py-2.5 rounded-xl font-bold text-sm transition-colors"
              >
                <LogIn size={16} /> Đăng nhập ngay
              </Link>
            </div>
          )}

          {/* Danh sách bình luận */}
          <div className="lg:col-span-2 space-y-4">
            {reviews.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#AFEEEE] p-10 text-center text-gray-500">
                Chưa có bình luận nào. Hãy là người đầu tiên đánh giá {teacher.name}!
              </div>
            ) : (
              reviews.map((rev) => (
                <div key={rev.id} className="bg-white rounded-2xl border border-[#AFEEEE]/80 p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#AFEEEE]/60 text-[#007575] font-black flex items-center justify-center">
                        {rev.author?.charAt(0)?.toUpperCase() || 'H'}
                      </div>
                      <div>
                        <p className="font-bold text-[#255456] text-sm">{rev.author}</p>
                        <p className="text-xs text-gray-400">{rev.createdAt}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          size={14}
                          className={s <= rev.rating ? 'text-amber-400 fill-amber-400' : 'text-gray-200'}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-gray-700 text-sm leading-relaxed pl-13">{rev.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MODAL XEM TRỰC TIẾP BÀI GIẢNG ĐA PHƯƠNG TIỆN */}
      {activeLesson && (
        <LessonViewerModal
          lesson={activeLesson}
          teacherName={teacher.name}
          onClose={() => setActiveLesson(null)}
        />
      )}
    </div>
  );
}
