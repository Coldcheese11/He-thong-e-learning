import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Star,
  Users,
  Clock,
  BookOpen,
  Play,
  CheckCircle,
  FileText,
  Award,
  Video,
  Image as ImageIcon,
  Link2,
  Paperclip,
  School,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { getCourses, saveCourses, subscribePlatformStore } from '../data/platformStore';
import { fetchCourseById, fetchLessonsForCourse } from '../utils/courseSync';
import LessonViewerModal from '../components/LessonViewerModal';

export default function CourseDetail() {
  const { id } = useParams();
  const [course, setCourse] = useState(null);
  const [liveLessons, setLiveLessons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeLesson, setActiveLesson] = useState(null);

  const [userStar, setUserStar] = useState(0);
  const [ratedNotice, setRatedNotice] = useState('');
  const [enrolled, setEnrolled] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    let active = true;

    const loadCourseData = async () => {
      setLoading(true);
      const [foundCourse, lessonList] = await Promise.all([
        fetchCourseById(id),
        fetchLessonsForCourse(id),
      ]);
      if (active) {
        setCourse(foundCourse);
        setLiveLessons(lessonList);
        setLoading(false);
      }
    };

    loadCourseData();
    const unsub = subscribePlatformStore(loadCourseData);
    return () => {
      active = false;
      unsub();
    };
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-24 text-center">
        <div className="w-10 h-10 rounded-full border-4 border-[#AFEEEE] border-t-[#008B8B] animate-spin mx-auto mb-3" />
        <p className="text-[#008B8B] font-bold">Đang tải thông tin khóa học & bài giảng...</p>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-20 text-center">
        <div className="bg-white rounded-3xl border border-[#AFEEEE] p-10 shadow-sm">
          <h2 className="text-2xl font-black text-[#255456] mb-3">Không tìm thấy khóa học</h2>
          <Link
            to="/courses"
            className="inline-flex items-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-6 py-3 rounded-xl font-bold"
          >
            <ArrowLeft size={18} /> Quay về Danh sách Khóa Học
          </Link>
        </div>
      </div>
    );
  }

  const handleRateCourse = async (stars) => {
    setUserStar(stars);
    const oldCount = Number(course.ratingCount || 1);
    const oldRating = Number(course.rating || 5);
    const newCount = oldCount + 1;
    const newRating = Number(((oldRating * oldCount + stars) / newCount).toFixed(1));

    setCourse((prev) => ({ ...prev, rating: newRating, ratingCount: newCount }));

    if (course.source === 'supabase') {
      await supabase
        .from('courses')
        .update({ rating: newRating, rating_count: newCount })
        .eq('id', course.id);
    } else {
      const updated = getCourses().map((c) =>
        String(c.id) === String(course.id)
          ? { ...c, rating: newRating, ratingCount: newCount }
          : c
      );
      saveCourses(updated);
    }

    setRatedNotice(`Cảm ơn bạn đã đánh giá ${stars} sao cho khóa học này!`);
  };

  const handleEnrollAndStart = () => {
    setEnrolled(true);
    if (liveLessons.length > 0) {
      setActiveLesson(liveLessons[0]);
    } else {
      const el = document.getElementById('course-curriculum');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const displayLessonsCount =
    liveLessons.length > 0 ? liveLessons.length : Number(course.lessonsCount || 0);

  return (
    <div className="max-w-[1300px] mx-auto px-4 lg:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/courses"
          className="inline-flex items-center gap-2 text-sm font-bold text-[#367588] hover:text-[#008B8B] bg-white px-4 py-2 rounded-xl border border-[#AFEEEE] shadow-sm"
        >
          <ArrowLeft size={16} /> Quay lại Danh sách Khóa Học
        </Link>
        {(localStorage.getItem('user_role') === 'teacher' ||
          localStorage.getItem('user_role') === 'super_admin') && (
          <Link
            to="/admin/courses"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#008B8B] bg-[#AFEEEE]/40 hover:bg-[#AFEEEE]/70 px-3.5 py-2 rounded-xl border border-[#48D1CC]/60 transition-colors"
          >
            + Giáo viên thêm / sửa bài giảng cho khóa này
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* CỘT TRÁI (2/3): THÔNG TIN & DANH SÁCH BÀI GIẢNG THỰC TẾ */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-3xl border border-[#AFEEEE] shadow-sm overflow-hidden">
            <div className="relative h-64 md:h-80 bg-[#255456]">
              <img src={course.cover} alt={course.title} className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#255456]/90 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-6 right-6 text-white">
                <div className="flex flex-wrap gap-2 mb-2">
                  <span className="bg-[#7FFFD4] text-[#255456] text-xs font-black px-3 py-1 rounded-full">
                    {course.subject}
                  </span>
                  <span className="bg-white/20 backdrop-blur-sm text-white text-xs font-bold px-3 py-1 rounded-full">
                    {course.grade}
                  </span>
                  {course.schoolName && (
                    <span className="bg-white/20 backdrop-blur-sm text-[#7FFFD4] text-xs font-bold px-3 py-1 rounded-full inline-flex items-center gap-1">
                      <School size={12} /> {course.schoolName}
                    </span>
                  )}
                  {course.source === 'supabase' && (
                    <span className="bg-[#008B8B] text-white text-xs font-bold px-3 py-1 rounded-full">
                      Khóa học trực tiếp
                    </span>
                  )}
                </div>
                <h1 className="text-2xl md:text-3xl font-black leading-tight">{course.title}</h1>
              </div>
            </div>

            <div className="p-6 md:p-8 space-y-6">
              {course.description && (
                <p className="text-gray-700 leading-relaxed whitespace-pre-line">{course.description}</p>
              )}

              {/* Thông tin người đăng khóa học */}
              <div className="flex flex-wrap items-center justify-between gap-4 bg-[#F4FAFA] p-4 rounded-2xl border border-[#AFEEEE]/70">
                <Link to={`/teachers/${course.teacherId || 'gv-1'}`} className="flex items-center gap-3 group">
                  <img
                    src={course.teacherAvatar || '/images/teacher-1.jpg'}
                    alt={course.teacherName}
                    className="w-12 h-12 rounded-full object-cover object-top border-2 border-[#008B8B]"
                  />
                  <div>
                    <p className="text-xs text-[#5F9EA0] font-bold">Giảng viên phụ trách</p>
                    <p className="font-black text-[#255456] group-hover:text-[#008B8B] transition-colors">
                      {course.teacherName}
                    </p>
                  </div>
                </Link>

                <div className="flex items-center gap-4 text-sm font-bold text-[#255456]">
                  <span className="flex items-center gap-1">
                    <Star size={16} className="text-amber-400 fill-amber-400" /> {course.rating} ({course.ratingCount})
                  </span>
                  <span className="flex items-center gap-1">
                    <Users size={16} className="text-[#008B8B]" /> {(course.studentsCount || 0).toLocaleString('vi-VN')}
                  </span>
                </div>
              </div>

              {/* PHẦN 1: BÀI GIẢNG THỰC TẾ DO GIÁO VIÊN ĐĂNG (XEM ĐƯỢC VIDEO / ẢNH / LINK / FILE) */}
              <div id="course-curriculum" className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xl font-black text-[#255456] flex items-center gap-2">
                    <Video size={20} className="text-[#008B8B]" /> Bài Giảng Trong Khóa Học ({liveLessons.length})
                  </h2>
                </div>

                {liveLessons.length > 0 ? (
                  <div className="space-y-3">
                    {liveLessons.map((lesson, idx) => (
                      <div
                        key={lesson.id}
                        className="p-4 md:p-5 rounded-2xl border border-[#AFEEEE] bg-[#F4FAFA]/75 hover:border-[#008B8B] hover:bg-white hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#008B8B] to-[#20B2AA] text-white font-black text-sm flex items-center justify-center shrink-0 shadow-sm">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 space-y-1">
                            <h3 className="font-bold text-[#255456] text-base leading-snug">
                              {lesson.title}
                            </h3>
                            {lesson.summary && (
                              <p className="text-xs text-gray-600 line-clamp-2">{lesson.summary}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#367588] pt-1">
                              <span className="inline-flex items-center gap-1 bg-white border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                                <Clock size={11} /> {lesson.duration}
                              </span>
                              {lesson.video_url && (
                                <span className="inline-flex items-center gap-1 bg-[#7FFFD4]/30 text-[#006D5B] px-2 py-0.5 rounded-md">
                                  <Video size={11} /> Video
                                </span>
                              )}
                              {lesson.image_urls?.length > 0 && (
                                <span className="inline-flex items-center gap-1 bg-white border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                                  <ImageIcon size={11} /> {lesson.image_urls.length} ảnh
                                </span>
                              )}
                              {lesson.external_links?.length > 0 && (
                                <span className="inline-flex items-center gap-1 bg-white border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                                  <Link2 size={11} /> {lesson.external_links.length} link
                                </span>
                              )}
                              {lesson.attachments?.length > 0 && (
                                <span className="inline-flex items-center gap-1 bg-white border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                                  <Paperclip size={11} /> {lesson.attachments.length} file
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => setActiveLesson(lesson)}
                          className="bg-[#008B8B] hover:bg-[#006D5B] text-white px-5 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm shrink-0 whitespace-nowrap transition-colors"
                        >
                          <Play size={14} fill="currentColor" /> Xem Bài Giảng
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-5 rounded-2xl bg-[#F4FAFA] border border-dashed border-[#5F9EA0]/50 text-sm text-[#367588] space-y-2">
                    <p className="font-bold text-[#255456]">
                      Chưa có bài giảng mới được tải lên riêng cho khóa học này.
                    </p>
                    <p className="text-xs text-gray-500">
                      Bạn có thể xem lộ trình dự kiến bên dưới hoặc vào trang{' '}
                      <Link to={`/teachers/${course.teacherId || 'gv-1'}`} className="text-[#008B8B] font-bold underline">
                        Hồ sơ {course.teacherName}
                      </Link>{' '}
                      để học các bài giảng miễn phí của thầy/cô.
                    </p>
                  </div>
                )}
              </div>

              {/* PHẦN 2: LỘ TRÌNH CHƯƠNG MẪU (NẾU CÓ) */}
              {(course.chapters || []).length > 0 && (
                <div>
                  <h2 className="text-lg font-black text-[#255456] mb-3 flex items-center gap-2">
                    <BookOpen size={18} className="text-[#008B8B]" /> Khung chương trình học
                  </h2>
                  <div className="space-y-2.5">
                    {course.chapters.map((chap, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl border border-[#AFEEEE]/80 bg-[#F4FAFA]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-xl bg-[#008B8B]/15 text-[#007575] font-black text-xs flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-[#255456] text-sm">{chap.title}</span>
                        </div>
                        <span className="text-xs font-semibold text-[#5F9EA0] shrink-0">
                          {chap.lessons} bài • {chap.duration}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* CỘT PHẢI (1/3): ĐĂNG KÝ HỌC & ĐÁNH GIÁ 1-5 SAO */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white rounded-3xl border border-[#AFEEEE] shadow-sm p-6 space-y-5 sticky top-24">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#5F9EA0]">Học phí trọn khóa</p>
              <p className="text-3xl font-black text-[#008B8B] mt-1">{course.price}</p>
            </div>

            <div className="space-y-2.5 text-sm text-gray-600 border-y border-[#AFEEEE]/60 py-4">
              <p className="flex items-center gap-2">
                <Play size={16} className="text-[#008B8B]" /> Tổng số:{' '}
                <strong>{displayLessonsCount} bài giảng</strong>
              </p>
              <p className="flex items-center gap-2">
                <Clock size={16} className="text-[#008B8B]" /> Thời lượng: <strong>{course.duration}</strong>
              </p>
              <p className="flex items-center gap-2">
                <FileText size={16} className="text-[#008B8B]" /> Kèm ảnh minh họa, link & file PDF/Word tải về
              </p>
              <p className="flex items-center gap-2">
                <Award size={16} className="text-[#008B8B]" /> Truy cập trọn đời mọi thiết bị
              </p>
            </div>

            {enrolled ? (
              <div className="bg-[#7FFFD4]/30 border border-[#20B2AA] text-[#006D5B] p-4 rounded-2xl text-center space-y-2">
                <CheckCircle size={28} className="mx-auto" />
                <p className="font-black text-sm">Bạn đã tham gia khóa học này!</p>
                {liveLessons.length > 0 ? (
                  <button
                    onClick={() => setActiveLesson(liveLessons[0])}
                    className="inline-block mt-1 text-xs font-bold underline text-[#007575]"
                  >
                    Mở bài giảng đầu tiên ngay →
                  </button>
                ) : (
                  <Link
                    to={`/teachers/${course.teacherId || 'gv-1'}`}
                    className="inline-block mt-1 text-xs font-bold underline text-[#007575]"
                  >
                    Vào xem bài giảng của giảng viên →
                  </Link>
                )}
              </div>
            ) : (
              <button
                onClick={handleEnrollAndStart}
                className="w-full bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] text-white font-black py-4 rounded-2xl shadow-lg shadow-[#48D1CC]/30 transition-all"
              >
                {liveLessons.length > 0 ? 'Vào Học Ngay (Mở Bài Giảng)' : 'Vào Học Ngay'}
              </button>
            )}

            {/* Đánh giá khóa học 1-5 sao */}
            <div className="pt-4 border-t border-[#AFEEEE]/60 space-y-2">
              <p className="text-xs font-black uppercase text-[#255456]">Đánh giá khóa học này (1 – 5 sao)</p>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => handleRateCourse(star)}
                    className="p-1 hover:scale-125 transition-transform"
                    title={`Chấm ${star} sao`}
                  >
                    <Star
                      size={24}
                      className={
                        star <= userStar ? 'text-amber-400 fill-amber-400' : 'text-gray-300 hover:text-amber-300'
                      }
                    />
                  </button>
                ))}
              </div>
              {ratedNotice && <p className="text-xs font-bold text-[#006D5B]">{ratedNotice}</p>}
            </div>
          </div>
        </div>
      </div>

      {/* TRÌNH XEM BÀI GIẢNG ĐA PHƯƠNG TIỆN THỰC TẾ */}
      {activeLesson && (
        <LessonViewerModal
          lesson={activeLesson}
          teacherName={course.teacherName}
          onClose={() => setActiveLesson(null)}
        />
      )}
    </div>
  );
}
