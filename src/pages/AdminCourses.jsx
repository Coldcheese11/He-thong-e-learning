import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Video,
  Plus,
  Edit3,
  Trash2,
  Save,
  X,
  Upload,
  Image as ImageIcon,
  Link2,
  FileText,
  Eye,
  ExternalLink,
  CheckCircle2,
  Cloud,
  HardDrive,
  Folder,
  FolderOpen,
  BarChart3,
  Target,
  Clock,
} from 'lucide-react';
import {
  COURSE_CATEGORIES,
  COURSE_GRADES,
  getTeachers,
} from '../data/platformStore';
import {
  CLASSES_UPDATED_EVENT,
  GRADE_BUCKETS,
  normalizeGradeId,
} from '../utils/gradeHierarchy';
import {
  fetchAllCoursesMerged,
  fetchAllLessons,
  upsertCourseRecord,
  deleteCourseRecord,
  upsertLessonRecord,
  deleteLessonRecord,
  uploadMediaFile,
} from '../utils/courseSync';
import {
  DEFAULT_LESSON_MINUTES,
  fetchCreatedClassesList,
  formatTargetScopeLabel,
  getLessonRequiredMinutes,
  matchTargetScope,
} from '../utils/courseClassTarget';
import LessonViewerModal from '../components/LessonViewerModal';
import ClassTargetSelector from '../components/ClassTargetSelector';
import TeacherCourseProgressPanel from '../components/TeacherCourseProgressPanel';
import { notifyStudentsForNewContent } from '../utils/notifications';

const SUBJECT_OPTIONS = COURSE_CATEGORIES.filter((c) => c.id !== 'all');
const GRADE_OPTIONS = COURSE_GRADES.filter((g) => g !== 'Tất cả khối');

const PRESET_COVERS = [
  { label: 'Toán Học', url: '/images/course-math.jpg' },
  { label: 'Vật Lý', url: '/images/course-physics.jpg' },
  { label: 'Hóa Học', url: '/images/course-chem.svg' },
  { label: 'Tiếng Anh', url: '/images/course-english.svg' },
  { label: 'Ngữ Văn', url: '/images/course-lit.jpg' },
  { label: 'Tin Học', url: '/images/course-cs.jpg' },
  { label: 'ĐGNL', url: '/images/course-dgnl.svg' },
];

function createEmptyCourseForm(defaultTeacher) {
  return {
    title: '',
    subject: 'Toán Học',
    grade: 'Khối 12',
    targetClasses: [],
    schoolName: localStorage.getItem('user_school') || '',
    teacherId: defaultTeacher?.id || localStorage.getItem('user_id') || 'gv-1',
    teacherName: localStorage.getItem('user_name') || defaultTeacher?.name || 'Giáo viên Onl-Learning',
    teacherAvatar: defaultTeacher?.avatar || '/images/teacher-1.jpg',
    cover: '/images/course-math.jpg',
    isFree: true,
    price: 'Miễn phí',
    duration: '20 giờ',
    lessonsCount: 10,
    description: '',
  };
}

function createEmptyLessonForm(defaultTeacher, defaultCourseId = '') {
  return {
    course_id: defaultCourseId,
    teacher_id: defaultTeacher?.id || localStorage.getItem('user_id') || 'gv-1',
    teacher_name: localStorage.getItem('user_name') || defaultTeacher?.name || 'Giáo viên Onl-Learning',
    title: '',
    summary: '',
    content: '',
    duration: `${DEFAULT_LESSON_MINUTES} phút`,
    required_minutes: DEFAULT_LESSON_MINUTES,
    target_classes: [],
    level: 'Cơ bản → 8+',
    lesson_order: 1,
    video_url: '',
    image_urls: [],
    external_links: [],
    attachments: [],
  };
}

export default function AdminCourses() {
  const teachers = getTeachers();
  const defaultTeacher = teachers[0];

  const [activeTab, setActiveTab] = useState('lessons'); // 'lessons' | 'courses' | 'progress'
  const [courses, setCourses] = useState([]);
  const [lessons, setLessons] = useState([]);
  const [createdClasses, setCreatedClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusBanner, setStatusBanner] = useState('');

  // Form Khóa học
  const [editingCourse, setEditingCourse] = useState(null);
  const [courseForm, setCourseForm] = useState(() => createEmptyCourseForm(defaultTeacher));

  // Form Bài giảng
  const [editingLesson, setEditingLesson] = useState(null);
  const [lessonForm, setLessonForm] = useState(() => createEmptyLessonForm(defaultTeacher));
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [selectedGradeFolder, setSelectedGradeFolder] = useState('all'); // 'all' | '10' | '11' | '12' | 'other'
  const [selectedClassFilter, setSelectedClassFilter] = useState('all');
  const [filterCourseId, setFilterCourseId] = useState('all');

  // Modal xem trước bài giảng (giống hệt học sinh xem)
  const [previewLesson, setPreviewLesson] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    const [courseRes, lessonRes, classesList] = await Promise.all([
      fetchAllCoursesMerged(),
      fetchAllLessons(),
      fetchCreatedClassesList(),
    ]);
    setCourses(courseRes.courses);
    setLessons(lessonRes.lessons);
    setCreatedClasses(classesList);
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
    const onClassesChanged = async () => {
      const classesList = await fetchCreatedClassesList();
      setCreatedClasses(classesList);
    };
    window.addEventListener(CLASSES_UPDATED_EVENT, onClassesChanged);
    return () => window.removeEventListener(CLASSES_UPDATED_EVENT, onClassesChanged);
  }, []);

  const flashBanner = (msg) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(''), 5000);
  };

  // =========================================================================
  // XỬ LÝ KHÓA HỌC
  // =========================================================================
  const handleSelectTeacherForCourse = (teacherId) => {
    const found = teachers.find((t) => t.id === teacherId);
    if (found) {
      setCourseForm((prev) => ({
        ...prev,
        teacherId: found.id,
        teacherName: found.name,
        teacherAvatar: found.avatar,
      }));
    } else {
      setCourseForm((prev) => ({
        ...prev,
        teacherId: localStorage.getItem('user_id') || 'gv-custom',
        teacherName: localStorage.getItem('user_name') || 'Giáo viên Onl-Learning',
      }));
    }
  };

  const handleUploadCourseCover = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadMediaFile(file, 'courses');
      setCourseForm((prev) => ({ ...prev, cover: uploaded.url }));
      flashBanner('✅ Đã tải ảnh bìa khóa học lên thành công!');
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    if (!courseForm.title.trim()) return alert('Vui lòng nhập tên khóa học!');
    setSaving(true);
    try {
      await upsertCourseRecord(courseForm, editingCourse);
      setEditingCourse(null);
      setCourseForm(createEmptyCourseForm(defaultTeacher));
      await loadAll();
      flashBanner('✅ Đã lưu khóa học thành công! Học sinh có thể xem ngay.');
    } catch (err) {
      alert('Lỗi lưu khóa học: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEditCourse = (c) => {
    setEditingCourse(c);
    setCourseForm({
      title: c.title || '',
      subject: c.subject || 'Toán Học',
      grade: c.grade || 'Khối 12',
      targetClasses: Array.isArray(c.targetClasses) ? c.targetClasses : [],
      schoolName: c.schoolName || '',
      teacherId: c.teacherId || 'gv-1',
      teacherName: c.teacherName || '',
      teacherAvatar: c.teacherAvatar || '/images/teacher-1.jpg',
      cover: c.cover || '/images/course-math.jpg',
      isFree: Boolean(c.isFree),
      price: c.price || 'Miễn phí',
      duration: c.duration || '20 giờ',
      lessonsCount: c.lessonsCount || 0,
      description: c.description || '',
    });
    setActiveTab('courses');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteCourse = async (c) => {
    if (!window.confirm(`Bạn có chắc muốn xóa khóa học "${c.title}"?`)) return;
    await deleteCourseRecord(c);
    await loadAll();
    flashBanner('🗑️ Đã xóa khóa học.');
  };

  // =========================================================================
  // XỬ LÝ BÀI GIẢNG ĐA PHƯƠNG TIỆN (VIDEO, ẢNH, LINK, TỆP UPLOAD)
  // =========================================================================
  const handleSelectTeacherForLesson = (teacherId) => {
    const found = teachers.find((t) => t.id === teacherId);
    if (found) {
      setLessonForm((prev) => ({
        ...prev,
        teacher_id: found.id,
        teacher_name: found.name,
      }));
    } else {
      setLessonForm((prev) => ({
        ...prev,
        teacher_id: localStorage.getItem('user_id') || 'gv-custom',
        teacher_name: localStorage.getItem('user_name') || 'Giáo viên Onl-Learning',
      }));
    }
  };

  const handleUploadLessonImages = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const uploadedUrls = [];
      for (const file of files) {
        const res = await uploadMediaFile(file, 'lecture_images');
        uploadedUrls.push(res.url);
      }
      setLessonForm((prev) => ({
        ...prev,
        image_urls: [...prev.image_urls, ...uploadedUrls],
      }));
      flashBanner(`✅ Đã đính kèm ${uploadedUrls.length} hình ảnh vào bài giảng!`);
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddImageByUrl = () => {
    const url = newImageUrl.trim();
    if (!url) return;
    setLessonForm((prev) => ({ ...prev, image_urls: [...prev.image_urls, url] }));
    setNewImageUrl('');
  };

  const handleRemoveLessonImage = (idx) => {
    setLessonForm((prev) => ({
      ...prev,
      image_urls: prev.image_urls.filter((_, i) => i !== idx),
    }));
  };

  const handleAddExternalLink = () => {
    const url = newLinkUrl.trim();
    if (!url) return alert('Vui lòng nhập đường dẫn (URL)!');
    const normalizedUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    setLessonForm((prev) => ({
      ...prev,
      external_links: [
        ...prev.external_links,
        { label: newLinkLabel.trim() || normalizedUrl, url: normalizedUrl },
      ],
    }));
    setNewLinkLabel('');
    setNewLinkUrl('');
  };

  const handleRemoveExternalLink = (idx) => {
    setLessonForm((prev) => ({
      ...prev,
      external_links: prev.external_links.filter((_, i) => i !== idx),
    }));
  };

  const handleUploadLessonFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const uploadedList = [];
      for (const file of files) {
        const res = await uploadMediaFile(file, 'lecture_files');
        uploadedList.push(res);
      }
      setLessonForm((prev) => ({
        ...prev,
        attachments: [...prev.attachments, ...uploadedList],
      }));
      flashBanner(`✅ Đã tải lên ${uploadedList.length} tệp đính kèm!`);
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRemoveAttachment = (idx) => {
    setLessonForm((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((_, i) => i !== idx),
    }));
  };

  const handleSaveLesson = async (e) => {
    e.preventDefault();
    if (!lessonForm.title.trim()) return alert('Vui lòng nhập tiêu đề bài giảng!');
    setSaving(true);
    try {
      const wasNew = !editingLesson;
      const savedTitle = lessonForm.title.trim();
      const savedCourseId = lessonForm.course_id;
      const res = await upsertLessonRecord(lessonForm, editingLesson);
      if (wasNew && res?.lesson) {
        const teacherName = lessonForm.teacher_name || localStorage.getItem('user_name') || 'Giáo viên';
        notifyStudentsForNewContent(localStorage.getItem('user_id'), {
          type: 'new_lesson',
          title: `Bài giảng mới: ${savedTitle}`,
          message: `${teacherName} vừa đăng bài giảng mới. Bấm vào để xem video & tài liệu ngay!`,
          link: savedCourseId ? `/courses/${savedCourseId}` : `/teachers/${lessonForm.teacher_id || 'gv-1'}`,
          actorName: teacherName,
        });
      }
      setEditingLesson(null);
      setLessonForm(createEmptyLessonForm(defaultTeacher, lessonForm.course_id));
      await loadAll();
      flashBanner('✅ Đã lưu bài giảng thành công! Học sinh vào Khóa học hoặc Trang Giáo viên sẽ xem được ngay.');
    } catch (err) {
      alert('Lỗi lưu bài giảng: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEditLesson = (lesson) => {
    const reqMin = getLessonRequiredMinutes(lesson);
    setEditingLesson(lesson);
    setLessonForm({
      course_id: lesson.course_id || '',
      teacher_id: lesson.teacher_id || 'gv-1',
      teacher_name: lesson.teacher_name || '',
      title: lesson.title || '',
      summary: lesson.summary || '',
      content: lesson.content || '',
      duration: lesson.duration || `${reqMin} phút`,
      required_minutes: reqMin,
      target_classes: Array.isArray(lesson.targetClasses) ? lesson.targetClasses : [],
      level: lesson.level || 'Cơ bản',
      lesson_order: lesson.lesson_order || 1,
      video_url: lesson.video_url || '',
      image_urls: Array.isArray(lesson.image_urls) ? lesson.image_urls : [],
      external_links: Array.isArray(lesson.external_links) ? lesson.external_links : [],
      attachments: Array.isArray(lesson.attachments) ? lesson.attachments : [],
    });
    setActiveTab('lessons');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteLesson = async (lesson) => {
    if (!window.confirm(`Xóa vĩnh viễn bài giảng "${lesson.title}"?`)) return;
    await deleteLessonRecord(lesson);
    await loadAll();
    flashBanner('🗑️ Đã xóa bài giảng.');
  };

  const courseGradeCounts = useMemo(() => {
    const counts = { all: courses.length, '10': 0, '11': 0, '12': 0, other: 0 };
    for (const c of courses) {
      const g = normalizeGradeId(c.grade || c.title);
      counts[g] = (counts[g] || 0) + 1;
    }
    return counts;
  }, [courses]);

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (selectedGradeFolder !== 'all' && normalizeGradeId(c.grade || c.title) !== selectedGradeFolder) {
        return false;
      }
      if (selectedClassFilter !== 'all') {
        return matchTargetScope(c.grade, c.targetClasses, [selectedClassFilter]).matched;
      }
      return true;
    });
  }, [courses, selectedGradeFolder, selectedClassFilter]);

  const allowedCourseIdsByGrade = useMemo(
    () => new Set(filteredCourses.map((c) => String(c.id))),
    [filteredCourses]
  );

  const filteredLessons = lessons.filter((l) => {
    if (selectedGradeFolder !== 'all') {
      if (l.course_id && !allowedCourseIdsByGrade.has(String(l.course_id))) return false;
      if (!l.course_id && normalizeGradeId(l.title) !== selectedGradeFolder) return false;
    }
    if (selectedClassFilter !== 'all') {
      const parentCourse = courses.find((c) => String(c.id) === String(l.course_id));
      const effectiveTargets =
        l.targetClasses?.length > 0 ? l.targetClasses : parentCourse?.targetClasses || [];
      const effectiveGrade = parentCourse?.grade || l.title;
      if (!matchTargetScope(effectiveGrade, effectiveTargets, [selectedClassFilter]).matched) {
        return false;
      }
    }
    if (filterCourseId !== 'all' && String(l.course_id || '') !== String(filterCourseId)) {
      return false;
    }
    return true;
  });

  const selectedCourseForLessonForm = useMemo(
    () => courses.find((c) => String(c.id) === String(lessonForm.course_id)) || null,
    [courses, lessonForm.course_id]
  );

  const visibleCreatedClassesInGrade = useMemo(() => {
    if (selectedGradeFolder === 'all') return createdClasses;
    return createdClasses.filter((c) => c.gradeId === selectedGradeFolder);
  }, [createdClasses, selectedGradeFolder]);

  const courseNameById = (cid) => {
    if (!cid) return 'Bài giảng tự do (Trang Giáo viên)';
    const found = courses.find((c) => String(c.id) === String(cid));
    return found ? found.title : `Khóa học #${cid}`;
  };

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#AFEEEE]/70 pb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-black text-[#255456] flex items-center gap-2.5">
            <Video className="text-[#008B8B]" size={28} /> Quản Lý Khóa Học & Bài Giảng
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Đăng và chỉnh sửa Khóa học, Bài giảng kèm Video (YouTube/Drive/MP4), Hình ảnh, Liên kết ngoài và File tài liệu (PDF/Word/Slide) cho Học sinh xem trực tiếp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 bg-[#F4FAFA] p-1.5 rounded-2xl border border-[#AFEEEE] self-start">
          <button
            onClick={() => setActiveTab('lessons')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${
              activeTab === 'lessons'
                ? 'bg-[#008B8B] text-white shadow-sm'
                : 'text-[#367588] hover:text-[#255456]'
            }`}
          >
            <Video size={16} /> Bài Giảng ({lessons.length})
          </button>
          <button
            onClick={() => setActiveTab('courses')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${
              activeTab === 'courses'
                ? 'bg-[#008B8B] text-white shadow-sm'
                : 'text-[#367588] hover:text-[#255456]'
            }`}
          >
            <BookOpen size={16} /> Khóa Học ({courses.length})
          </button>
          <button
            onClick={() => setActiveTab('progress')}
            className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all ${
              activeTab === 'progress'
                ? 'bg-[#008B8B] text-white shadow-sm'
                : 'text-[#367588] hover:text-[#255456]'
            }`}
          >
            <BarChart3 size={16} /> Tiến Độ Học Sinh theo Lớp
          </button>
        </div>
      </div>

      {/* THÔNG BÁO THÀNH CÔNG */}
      {statusBanner && (
        <div className="bg-[#7FFFD4]/25 border border-[#20B2AA] text-[#006D5B] rounded-2xl px-4 py-3 text-sm font-bold flex items-center gap-2">
          <CheckCircle2 size={18} /> {statusBanner}
        </div>
      )}

      {/* THƯ MỤC KHỐI LỚP: KHỐI 10 / KHỐI 11 / KHỐI 12 / ĐGNL -> KHÓA HỌC -> BÀI GIẢNG */}
      <div className="bg-white/95 rounded-2xl border border-[#AFEEEE] p-4 space-y-2.5 shadow-xs">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#5F9EA0]">
          Thư mục Khối lớp (Khối 10 / 11 / 12 → Khóa học → Bài giảng)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedGradeFolder('all');
              setSelectedClassFilter('all');
              setFilterCourseId('all');
            }}
            className={`px-3 py-2.5 rounded-xl border-2 text-left transition-all flex items-center justify-between gap-2 ${
              selectedGradeFolder === 'all'
                ? 'bg-[#AFEEEE]/45 border-[#008B8B] text-[#006D5B] shadow-xs'
                : 'bg-[#FAFDFD] border-[#AFEEEE]/60 text-[#367588] hover:border-[#48D1CC]'
            }`}
          >
            <span className="font-black text-xs truncate">📁 Tất cả khối</span>
            <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white text-[#007575]">
              {courseGradeCounts.all}
            </span>
          </button>
          {GRADE_BUCKETS.map((g) => {
            const active = selectedGradeFolder === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setSelectedGradeFolder(g.id);
                  setSelectedClassFilter('all');
                  setFilterCourseId('all');
                }}
                className={`px-3 py-2.5 rounded-xl border-2 text-left transition-all flex items-center justify-between gap-2 ${
                  active
                    ? 'bg-[#AFEEEE]/50 border-[#008B8B] text-[#006D5B] shadow-xs'
                    : 'bg-[#FAFDFD] border-[#AFEEEE]/60 text-[#255456] hover:border-[#48D1CC]'
                }`}
              >
                <span className="font-black text-xs truncate inline-flex items-center gap-1.5">
                  {active ? (
                    <FolderOpen size={15} className="text-[#008B8B] shrink-0" />
                  ) : (
                    <Folder size={15} className="text-[#5F9EA0] shrink-0" />
                  )}
                  <span className="truncate">{g.label}</span>
                </span>
                <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white text-[#007575]">
                  {courseGradeCounts[g.id] || 0}
                </span>
              </button>
            );
          })}
        </div>

        {/* Lọc nhanh theo lớp đã tạo (khi ở tab Bài giảng / Khóa học) */}
        {activeTab !== 'progress' && visibleCreatedClassesInGrade.length > 0 && (
          <div className="pt-2 border-t border-[#AFEEEE]/50 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[#5F9EA0] mr-1 inline-flex items-center gap-1">
              <Target size={12} /> Lọc nhanh theo lớp đã tạo:
            </span>
            <button
              type="button"
              onClick={() => setSelectedClassFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                selectedClassFilter === 'all'
                  ? 'bg-[#008B8B] text-white border-[#008B8B]'
                  : 'bg-[#F4FAFA] text-[#367588] border-[#AFEEEE] hover:border-[#008B8B]'
              }`}
            >
              Tất cả lớp
            </button>
            {visibleCreatedClassesInGrade.map((cls) => (
              <button
                key={cls.id}
                type="button"
                onClick={() => setSelectedClassFilter(cls.name)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                  selectedClassFilter === cls.name
                    ? 'bg-[#008B8B] text-white border-[#008B8B]'
                    : 'bg-white text-[#255456] border-[#AFEEEE] hover:bg-[#F4FAFA]'
                }`}
              >
                {cls.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* TAB 3: THEO DÕI TIẾN ĐỘ HỌC SINH THEO TỪNG LỚP                    */}
      {/* ================================================================= */}
      {activeTab === 'progress' && (
        <TeacherCourseProgressPanel
          courses={courses}
          lessons={lessons}
          createdClasses={createdClasses}
          selectedGradeFolder={selectedGradeFolder}
        />
      )}

      {/* ================================================================= */}
      {/* TAB 1: QUẢN LÝ BÀI GIẢNG ĐA PHƯƠNG TIỆN                            */}
      {/* ================================================================= */}
      {activeTab === 'lessons' && (
        <div className="space-y-8">
          <form
            onSubmit={handleSaveLesson}
            className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-3xl p-5 md:p-7 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg md:text-xl font-black text-[#255456] flex items-center gap-2">
                {editingLesson ? (
                  <>
                    <Edit3 size={20} className="text-[#008B8B]" /> Đang chỉnh sửa bài giảng
                  </>
                ) : (
                  <>
                    <Plus size={20} className="text-[#008B8B]" /> Đăng Bài Giảng Mới (Ảnh + Link + File + Video)
                  </>
                )}
              </h2>
              {editingLesson && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLesson(null);
                    setLessonForm(createEmptyLessonForm(defaultTeacher));
                  }}
                  className="text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl flex items-center gap-1"
                >
                  <X size={14} /> Hủy chỉnh sửa
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Tiêu đề bài giảng *
                </label>
                <input
                  type="text"
                  required
                  value={lessonForm.title}
                  onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                  placeholder="VD: Bài 1: Tư duy giải nhanh cực trị hàm hợp (Kèm file bài tập)"
                  className="w-full px-4 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Gắn vào Khóa học
                </label>
                <select
                  value={lessonForm.course_id}
                  onChange={(e) => setLessonForm({ ...lessonForm, course_id: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                >
                  <option value="">— Chỉ hiện ở Trang Giáo viên —</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.subject}] {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Giáo viên giảng dạy
                </label>
                <select
                  value={lessonForm.teacher_id}
                  onChange={(e) => handleSelectTeacherForLesson(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.subject})
                    </option>
                  ))}
                  {localStorage.getItem('user_name') && (
                    <option value={localStorage.getItem('user_id') || 'gv-custom'}>
                      Tài khoản hiện tại: {localStorage.getItem('user_name')}
                    </option>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                    Thời lượng chuẩn (phút)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="300"
                    value={lessonForm.required_minutes ?? DEFAULT_LESSON_MINUTES}
                    onChange={(e) => {
                      const mins = Math.max(1, Number(e.target.value) || DEFAULT_LESSON_MINUTES);
                      setLessonForm({
                        ...lessonForm,
                        required_minutes: mins,
                        duration: `${mins} phút`,
                      });
                    }}
                    placeholder="20"
                    className="w-full px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm font-bold text-[#007575] outline-none focus:border-[#008B8B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                    Thứ tự bài
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={lessonForm.lesson_order}
                    onChange={(e) =>
                      setLessonForm({ ...lessonForm, lesson_order: Number(e.target.value) || 1 })
                    }
                    className="w-full px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Mức độ / Nhãn
                </label>
                <input
                  type="text"
                  value={lessonForm.level}
                  onChange={(e) => setLessonForm({ ...lessonForm, level: e.target.value })}
                  placeholder="Cơ bản / Vận dụng cao / Chữa đề"
                  className="w-full px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm outline-none"
                />
              </div>
            </div>

            {/* CHỌN LỚP CỤ THỂ HOẶC ĐĂNG CHO TOÀN KHỐI */}
            <ClassTargetSelector
              grade={selectedCourseForLessonForm?.grade || 'Khối 12'}
              value={lessonForm.target_classes || []}
              onChange={(next) => setLessonForm({ ...lessonForm, target_classes: next })}
              createdClasses={createdClasses}
              label="Chọn Lớp được giao Bài giảng này (hoặc đăng cho Toàn khối)"
              wholeGradeHelper="Để mặc định Toàn khối (kế thừa từ khóa học) hoặc bấm 'Chọn lớp cụ thể' để giao đích danh lớp 12A1, 12A2..."
              compact
            />

            {/* TÓM TẮT & NỘI DUNG */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Tóm tắt ngắn (hiện trên thẻ bài giảng)
                </label>
                <textarea
                  rows={3}
                  value={lessonForm.summary}
                  onChange={(e) => setLessonForm({ ...lessonForm, summary: e.target.value })}
                  placeholder="Mục tiêu cần nắm sau bài giảng này..."
                  className="w-full px-4 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Nội dung bài giảng chi tiết (hỗ trợ công thức LaTeX $...$)
                </label>
                <textarea
                  rows={3}
                  value={lessonForm.content}
                  onChange={(e) => setLessonForm({ ...lessonForm, content: e.target.value })}
                  placeholder="Nhập kiến thức trọng tâm, công thức, ghi chú cho học sinh..."
                  className="w-full px-4 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                />
              </div>
            </div>

            {/* LINK VIDEO BÀI GIẢNG */}
            <div>
              <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                Link Video bài giảng (YouTube / Google Drive / link MP4 trực tiếp)
              </label>
              <input
                type="url"
                value={lessonForm.video_url}
                onChange={(e) => setLessonForm({ ...lessonForm, video_url: e.target.value })}
                placeholder="VD: https://www.youtube.com/watch?v=... hoặc https://drive.google.com/file/d/.../view"
                className="w-full px-4 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
              />
            </div>

            {/* 3 KHỐI ĐÍNH KÈM: ẢNH + LINK NGOÀI + TỆP UPLOAD */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* 1. HÌNH ẢNH MINH HỌA */}
              <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-[#008B8B] flex items-center gap-1.5">
                    <ImageIcon size={15} /> Hình ảnh ({lessonForm.image_urls.length})
                  </span>
                  <label className="cursor-pointer inline-flex items-center gap-1 text-xs font-bold bg-[#AFEEEE]/50 hover:bg-[#AFEEEE] text-[#007575] px-2.5 py-1 rounded-lg transition-colors">
                    <Upload size={13} /> Tải ảnh
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploading}
                      onChange={handleUploadLessonImages}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="Hoặc dán link ảnh..."
                    className="flex-1 px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg outline-none focus:border-[#008B8B]"
                  />
                  <button
                    type="button"
                    onClick={handleAddImageByUrl}
                    className="px-2.5 py-1.5 bg-[#008B8B] text-white text-xs font-bold rounded-lg hover:bg-[#006D5B]"
                  >
                    Thêm
                  </button>
                </div>

                {lessonForm.image_urls.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {lessonForm.image_urls.map((url, idx) => (
                      <div key={idx} className="relative group rounded-lg overflow-hidden border border-gray-200">
                        <img src={url} alt="" className="w-full h-16 object-cover" />
                        <button
                          type="button"
                          onClick={() => handleRemoveLessonImage(idx)}
                          className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-0.5 opacity-90 hover:opacity-100"
                        >
                          <X size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. LIÊN KẾT NGOÀI */}
              <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 space-y-3">
                <span className="text-xs font-black uppercase text-[#008B8B] flex items-center gap-1.5">
                  <Link2 size={15} /> Link tham khảo ({lessonForm.external_links.length})
                </span>

                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={newLinkLabel}
                    onChange={(e) => setNewLinkLabel(e.target.value)}
                    placeholder="Tên hiển thị (VD: Slide bài giảng)"
                    className="w-full px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg outline-none focus:border-[#008B8B]"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newLinkUrl}
                      onChange={(e) => setNewLinkUrl(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg outline-none focus:border-[#008B8B]"
                    />
                    <button
                      type="button"
                      onClick={handleAddExternalLink}
                      className="px-2.5 py-1.5 bg-[#008B8B] text-white text-xs font-bold rounded-lg hover:bg-[#006D5B]"
                    >
                      Thêm
                    </button>
                  </div>
                </div>

                {lessonForm.external_links.length > 0 && (
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {lessonForm.external_links.map((lk, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 bg-[#F4FAFA] px-2.5 py-1.5 rounded-lg text-xs"
                      >
                        <span className="truncate font-semibold text-[#007575]">{lk.label}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveExternalLink(idx)}
                          className="text-red-500 hover:text-red-700 shrink-0"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. TỆP TÀI LIỆU ĐÍNH KÈM */}
              <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-[#008B8B] flex items-center gap-1.5">
                    <FileText size={15} /> File tài liệu ({lessonForm.attachments.length})
                  </span>
                  <label className="cursor-pointer inline-flex items-center gap-1 text-xs font-bold bg-[#AFEEEE]/50 hover:bg-[#AFEEEE] text-[#007575] px-2.5 py-1 rounded-lg transition-colors">
                    <Upload size={13} /> Tải file
                    <input
                      type="file"
                      multiple
                      disabled={uploading}
                      onChange={handleUploadLessonFiles}
                      className="hidden"
                    />
                  </label>
                </div>

                <p className="text-[11px] text-gray-500">
                  Hỗ trợ PDF, Word (.docx), PowerPoint (.pptx), Excel, ZIP, TeX... Học sinh xem trực tiếp hoặc tải về.
                </p>

                {lessonForm.attachments.length > 0 && (
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {lessonForm.attachments.map((att, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 bg-[#F4FAFA] px-2.5 py-1.5 rounded-lg text-xs"
                      >
                        <span className="truncate font-semibold text-[#255456]">{att.name}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(idx)}
                          className="text-red-500 hover:text-red-700 shrink-0"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPreviewLesson(lessonForm)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold bg-white border border-[#48D1CC] text-[#007575] hover:bg-[#AFEEEE]/40 transition-colors"
              >
                <Eye size={16} /> Xem trước giao diện Học sinh
              </button>

              <button
                type="submit"
                disabled={saving || uploading}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-black bg-[#008B8B] hover:bg-[#006D5B] text-white shadow-md disabled:opacity-50 transition-colors"
              >
                <Save size={16} />{' '}
                {uploading
                  ? 'Đang tải tệp lên...'
                  : saving
                  ? 'Đang lưu...'
                  : editingLesson
                  ? 'Lưu thay đổi bài giảng'
                  : 'Đăng bài giảng ngay'}
              </button>
            </div>
          </form>

          {/* DANH SÁCH BÀI GIẢNG ĐÃ ĐĂNG */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-lg font-black text-[#255456]">
                Danh sách Bài giảng đã tạo ({filteredLessons.length})
              </h3>
              <select
                value={filterCourseId}
                onChange={(e) => setFilterCourseId(e.target.value)}
                className="px-3.5 py-2 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm outline-none focus:border-[#008B8B]"
              >
                <option value="all">Tất cả khóa học</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <div className="text-center py-10 text-[#008B8B] font-bold">Đang tải danh sách bài giảng...</div>
            ) : filteredLessons.length === 0 ? (
              <div className="bg-[#F4FAFA] border border-dashed border-[#5F9EA0]/50 rounded-2xl p-10 text-center text-gray-500 text-sm">
                Chưa có bài giảng nào được tạo. Hãy dùng biểu mẫu phía trên để đăng bài giảng đầu tiên!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredLessons.map((lesson) => (
                  <div
                    key={lesson.id}
                    className="bg-white border border-[#AFEEEE] rounded-2xl p-4 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#AFEEEE]/50 text-[#007575] truncate max-w-[70%]">
                          {courseNameById(lesson.course_id)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            lesson.source === 'supabase'
                              ? 'bg-[#7FFFD4]/35 text-[#006D5B]'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {lesson.source === 'supabase' ? <Cloud size={11} /> : <HardDrive size={11} />}
                          {lesson.source === 'supabase' ? 'Supabase' : 'Cục bộ'}
                        </span>
                      </div>

                      <h4 className="font-bold text-[#255456] text-base leading-snug">{lesson.title}</h4>
                      {lesson.summary && (
                        <p className="text-xs text-gray-500 line-clamp-2">{lesson.summary}</p>
                      )}

                      <div className="flex flex-wrap gap-2 text-[11px] font-bold text-[#367588] pt-1">
                        <span className="bg-[#F4FAFA] border border-[#AFEEEE] px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                          <Clock size={11} /> {getLessonRequiredMinutes(lesson)} phút
                        </span>
                        {lesson.targetClasses?.length > 0 && (
                          <span className="bg-[#E8F8F8] border border-[#48D1CC] text-[#006D5B] px-2 py-0.5 rounded-md">
                            🎯 {formatTargetScopeLabel('', lesson.targetClasses)}
                          </span>
                        )}
                        {lesson.video_url && (
                          <span className="bg-[#F4FAFA] border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                            🎬 Có Video
                          </span>
                        )}
                        {lesson.image_urls?.length > 0 && (
                          <span className="bg-[#F4FAFA] border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                            🖼️ {lesson.image_urls.length} ảnh
                          </span>
                        )}
                        {lesson.external_links?.length > 0 && (
                          <span className="bg-[#F4FAFA] border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                            🔗 {lesson.external_links.length} link
                          </span>
                        )}
                        {lesson.attachments?.length > 0 && (
                          <span className="bg-[#F4FAFA] border border-[#AFEEEE] px-2 py-0.5 rounded-md">
                            📎 {lesson.attachments.length} file
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-100">
                      <span className="text-xs text-gray-500 truncate">
                        GV: <strong className="text-[#255456]">{lesson.teacher_name}</strong>
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => setPreviewLesson(lesson)}
                          className="p-2 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 text-[#008B8B] transition-colors"
                          title="Xem như Học sinh"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          onClick={() => handleEditLesson(lesson)}
                          className="px-3 py-1.5 rounded-xl bg-[#AFEEEE]/45 hover:bg-[#008B8B] text-[#007575] hover:text-white text-xs font-bold flex items-center gap-1 transition-colors"
                        >
                          <Edit3 size={13} /> Sửa
                        </button>
                        <button
                          onClick={() => handleDeleteLesson(lesson)}
                          className="p-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition-colors"
                          title="Xóa bài giảng"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: QUẢN LÝ KHÓA HỌC                                            */}
      {/* ================================================================= */}
      {activeTab === 'courses' && (
        <div className="space-y-8">
          <form
            onSubmit={handleSaveCourse}
            className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-3xl p-5 md:p-7 space-y-5"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg md:text-xl font-black text-[#255456] flex items-center gap-2">
                {editingCourse ? (
                  <>
                    <Edit3 size={20} className="text-[#008B8B]" /> Chỉnh sửa Khóa học
                  </>
                ) : (
                  <>
                    <Plus size={20} className="text-[#008B8B]" /> Tạo Khóa Học Mới
                  </>
                )}
              </h2>
              {editingCourse && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCourse(null);
                    setCourseForm(createEmptyCourseForm(defaultTeacher));
                  }}
                  className="text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl flex items-center gap-1"
                >
                  <X size={14} /> Hủy chỉnh sửa
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Tên khóa học *
                </label>
                <input
                  type="text"
                  required
                  value={courseForm.title}
                  onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                  placeholder="VD: Chinh phục Toán 12 Toàn diện 2026"
                  className="w-full px-4 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Môn học
                </label>
                <select
                  value={courseForm.subject}
                  onChange={(e) => setCourseForm({ ...courseForm, subject: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm outline-none"
                >
                  {SUBJECT_OPTIONS.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Khối lớp
                </label>
                <select
                  value={courseForm.grade}
                  onChange={(e) => setCourseForm({ ...courseForm, grade: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm outline-none"
                >
                  {GRADE_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Trường học / Đơn vị (Để trống để xóa)
                </label>
                <input
                  type="text"
                  value={courseForm.schoolName || ''}
                  onChange={(e) => setCourseForm({ ...courseForm, schoolName: e.target.value })}
                  placeholder="VD: THPT Chu Văn An"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Giáo viên phụ trách
                </label>
                <select
                  value={courseForm.teacherId}
                  onChange={(e) => handleSelectTeacherForCourse(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm outline-none"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.subject})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                    Thời lượng
                  </label>
                  <input
                    type="text"
                    value={courseForm.duration}
                    onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
                    placeholder="24 giờ"
                    className="w-full px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                    Học phí
                  </label>
                  <input
                    type="text"
                    value={courseForm.price}
                    onChange={(e) =>
                      setCourseForm({
                        ...courseForm,
                        price: e.target.value,
                        isFree: e.target.value.trim().toLowerCase() === 'miễn phí',
                      })
                    }
                    placeholder="Miễn phí / 590.000đ"
                    className="w-full px-3 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm outline-none"
                  />
                </div>
              </div>
            </div>

            {/* CHỌN LỚP CỤ THỂ HOẶC ĐĂNG CHO TOÀN KHỐI */}
            <ClassTargetSelector
              grade={courseForm.grade}
              value={courseForm.targetClasses || []}
              onChange={(next) => setCourseForm({ ...courseForm, targetClasses: next })}
              createdClasses={createdClasses}
              label="Phạm vi Lớp học cho Khóa học này"
              wholeGradeHelper="Mặc định đăng cho Toàn khối — hoặc chọn lớp cụ thể từ danh sách lớp đã tạo trong 'Lớp & Học viên' (12A1..12A10...)."
            />

            {/* ẢNH BÌA KHÓA HỌC */}
            <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 flex flex-col md:flex-row gap-4 items-center">
              <img
                src={courseForm.cover}
                alt="Cover preview"
                className="w-40 h-24 rounded-xl object-cover border border-[#AFEEEE] shrink-0"
              />
              <div className="flex-1 space-y-2 w-full">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-bold bg-[#008B8B] hover:bg-[#006D5B] text-white px-3.5 py-2 rounded-xl transition-colors">
                    <Upload size={14} /> Tải ảnh bìa từ máy
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploading}
                      onChange={handleUploadCourseCover}
                      className="hidden"
                    />
                  </label>
                  {PRESET_COVERS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setCourseForm({ ...courseForm, cover: p.url })}
                      className={`text-xs font-bold px-2.5 py-1.5 rounded-lg border transition-colors ${
                        courseForm.cover === p.url
                          ? 'bg-[#AFEEEE] border-[#008B8B] text-[#255456]'
                          : 'bg-[#F4FAFA] border-gray-200 text-gray-600 hover:bg-[#AFEEEE]/40'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={courseForm.cover}
                  onChange={(e) => setCourseForm({ ...courseForm, cover: e.target.value })}
                  placeholder="Hoặc dán đường dẫn ảnh bìa..."
                  className="w-full px-3 py-1.5 text-xs border border-gray-200 rounded-lg outline-none focus:border-[#008B8B]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                Mô tả chi tiết khóa học
              </label>
              <textarea
                rows={3}
                value={courseForm.description}
                onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                placeholder="Lộ trình học, đối tượng phù hợp, kết quả đạt được..."
                className="w-full px-4 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving || uploading}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-black bg-[#008B8B] hover:bg-[#006D5B] text-white shadow-md disabled:opacity-50 transition-colors"
              >
                <Save size={16} />{' '}
                {saving
                  ? 'Đang lưu...'
                  : editingCourse
                  ? 'Lưu thay đổi Khóa học'
                  : 'Tạo Khóa học mới'}
              </button>
            </div>
          </form>

          {/* DANH SÁCH KHÓA HỌC THEO KHỐI ĐÃ CHỌN */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredCourses.slice(0, 24).map((course) => {
              const attachedCount = lessons.filter(
                (l) => String(l.course_id) === String(course.id)
              ).length;

              return (
                <div
                  key={course.id}
                  className="bg-white border border-[#AFEEEE] rounded-2xl overflow-hidden shadow-sm flex flex-col"
                >
                  <div className="relative h-32">
                    <img src={course.cover} alt={course.title} className="w-full h-full object-cover" />
                    <span
                      className={`absolute top-2 right-2 text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        course.source === 'supabase'
                          ? 'bg-[#008B8B] text-white'
                          : 'bg-black/60 text-white'
                      }`}
                    >
                      {course.source === 'supabase' ? 'Supabase Cloud' : 'Mẫu hệ thống'}
                    </span>
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-bold text-[#008B8B]">
                        {course.subject} • {formatTargetScopeLabel(course.grade, course.targetClasses)}
                        {course.schoolName ? ` • 🏫 ${course.schoolName}` : ''}
                      </div>
                      <h4 className="font-bold text-sm text-[#255456] line-clamp-2 mt-1">
                        {course.title}
                      </h4>
                      <div className="text-xs text-gray-500 mt-1.5">
                        GV: {course.teacherName} • <strong>{attachedCount}</strong> bài giảng thực tế
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-100">
                      <button
                        onClick={() => {
                          setLessonForm(createEmptyLessonForm(defaultTeacher, String(course.id)));
                          setEditingLesson(null);
                          setActiveTab('lessons');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="flex-1 text-xs font-bold bg-[#008B8B] hover:bg-[#006D5B] text-white px-2.5 py-1.5 rounded-lg transition-colors"
                      >
                        + Đăng bài giảng
                      </button>
                      <Link
                        to={`/courses/${course.id}`}
                        className="p-1.5 rounded-lg bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 text-[#007575]"
                        title="Xem trang khóa học"
                      >
                        <ExternalLink size={14} />
                      </Link>
                      <button
                        onClick={() => handleEditCourse(course)}
                        className="p-1.5 rounded-lg bg-[#AFEEEE]/45 hover:bg-[#008B8B] text-[#007575] hover:text-white transition-colors"
                        title="Sửa khóa học"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        onClick={() => handleDeleteCourse(course)}
                        className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition-colors"
                        title="Xóa khóa học"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL XEM TRƯỚC BÀI GIẢNG */}
      {previewLesson && (
        <LessonViewerModal
          lesson={previewLesson}
          teacherName={previewLesson.teacher_name}
          isPreview
          onClose={() => setPreviewLesson(null)}
        />
      )}
    </div>
  );
}
