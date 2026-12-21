import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert, Plus, Trash2, Edit, Save, BookOpen, Layers, ArrowLeft,
  Users, FileText, MessageSquare, GraduationCap, Lock, LogOut, X, CheckCircle, Palette
} from 'lucide-react';
import SuperAdminThemePanel from '../components/SuperAdminThemePanel';
import { supabase } from '../supabaseClient';
import {
  COURSE_CATEGORIES,
  COURSE_GRADES,
  SUPER_ADMIN_CREDENTIALS,
  getCourses,
  getTeachers,
  saveTeachers,
  getCommunityPosts,
  saveCommunityPosts,
  getLocalAccounts,
  saveLocalAccounts,
  isSuperAdminSession,
  setSuperAdminSession,
  subscribePlatformStore,
} from '../data/platformStore';
import {
  fetchAllCoursesMerged,
  upsertCourseRecord,
  deleteCourseRecord,
} from '../utils/courseSync';
import { formatVietnamDateTime } from '../utils/examGrading';

const COVER_OPTIONS = [
  { label: 'Ảnh Toán Học', value: '/images/course-math.jpg' },
  { label: 'Ảnh Vật Lý', value: '/images/course-physics.jpg' },
  { label: 'Ảnh Hóa Học', value: '/images/course-chem.svg' },
  { label: 'Ảnh Tiếng Anh', value: '/images/course-english.svg' },
  { label: 'Ảnh Ngữ Văn', value: '/images/course-lit.jpg' },
  { label: 'Ảnh Tin Học', value: '/images/course-cs.jpg' },
  { label: 'Ảnh ĐGNL / HSA / TSA', value: '/images/course-dgnl.svg' },
];

export default function SuperAdmin() {
  // Bảo vệ truy cập: Chỉ SuperAdmin xác thực mới vào được
  const [authorized, setAuthorized] = useState(() => isSuperAdminSession());
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState('subjects');
  const [statusBanner, setStatusBanner] = useState('');

  // 1. Môn học / Danh mục (Supabase subjects)
  const [subjects, setSubjects] = useState([]);
  const [newSubject, setNewSubject] = useState('');
  const [editingSubjectId, setEditingSubjectId] = useState(null);
  const [editingSubjectName, setEditingSubjectName] = useState('');

  // 2. Khóa học (platformStore)
  const [courses, setCourses] = useState(() => getCourses());
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [courseForm, setCourseForm] = useState({
    title: '',
    subject: 'Toán Học',
    grade: 'Khối 12',
    teacherId: 'gv-1',
    cover: '/images/course-math.jpg',
    price: '590.000đ',
    lessonsCount: 30,
    duration: '24 giờ',
    rating: 4.9,
    description: '',
  });

  // 3. Đội ngũ Giáo viên (platformStore)
  const [teachers, setTeachers] = useState(() => getTeachers());
  const [editingTeacherId, setEditingTeacherId] = useState(null);
  const [teacherForm, setTeacherForm] = useState({
    name: '',
    roleTitle: '',
    subject: 'Toán Học',
    specialty: '',
    experience: '8 năm kinh nghiệm',
    avatar: '/images/teacher-1.jpg',
    bio: '',
  });
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonDuration, setNewLessonDuration] = useState('45 phút');
  const [newLessonTeacherId, setNewLessonTeacherId] = useState('gv-1');

  // 4. Tài khoản Giáo viên & Học sinh (Supabase users + fallback local)
  const [accounts, setAccounts] = useState([]);
  const [accountsSource, setAccountsSource] = useState('supabase');
  const [editingAccountId, setEditingAccountId] = useState(null);
  const [accountForm, setAccountForm] = useState({
    full_name: '',
    email: '',
    phone_number: '',
    role: 'student',
    password_hash: '',
  });

  // 5. Bài thi / Đề thi (Supabase exams)
  const [exams, setExams] = useState([]);
  const [editingExamId, setEditingExamId] = useState(null);
  const [examForm, setExamForm] = useState({
    title: '',
    duration: 45,
    grade: 'Khối 12',
    is_public: true,
  });

  // 6. Cộng đồng (Bài viết & Bình luận)
  const [communityPosts, setCommunityPosts] = useState(() => getCommunityPosts());

  const flashBanner = (msg) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(''), 3000);
  };

  useEffect(() => {
    if (!authorized) return;

    const fetchSupabaseAll = async () => {
      try {
        const [
          { data: subData },
          { data: userData, error: userErr },
          { data: examData },
          courseRes,
          { data: dbPosts, error: postErr },
          { data: dbComments, error: cmtErr },
          { data: dbReviews, error: revErr },
        ] = await Promise.all([
          supabase.from('subjects').select('*').order('created_at', { ascending: true }),
          supabase.from('users').select('*').order('created_at', { ascending: false }),
          supabase.from('exams').select('*, subjects(name)').order('created_at', { ascending: false }),
          fetchAllCoursesMerged(),
          supabase.from('community_posts').select('*').order('created_at', { ascending: false }),
          supabase.from('community_comments').select('*').order('created_at', { ascending: true }),
          supabase.from('teacher_reviews').select('*').order('created_at', { ascending: false }),
        ]);

        if (subData) setSubjects(subData);
        if (!userErr && userData && userData.length > 0) {
          setAccounts(userData);
          setAccountsSource('supabase');
        } else {
          setAccounts(getLocalAccounts());
          setAccountsSource('local');
        }
        if (examData) setExams(examData);
        if (courseRes?.courses) setCourses(courseRes.courses);

        // Gộp bài viết & bình luận từ Supabase + cục bộ để SuperAdmin kiểm duyệt đầy đủ
        const localPosts = getCommunityPosts();
        if (!postErr && !cmtErr) {
          const cmtsByPost = {};
          for (const c of dbComments || []) {
            const pid = String(c.post_id);
            if (!cmtsByPost[pid]) cmtsByPost[pid] = [];
            cmtsByPost[pid].push({
              id: c.id,
              authorName: c.author_name,
              authorRole: c.author_role || 'student',
              content: c.content,
              createdAt: formatVietnamDateTime(c.created_at),
              source: 'supabase',
            });
          }
          const mappedDbPosts = (dbPosts || []).map((p) => ({
            id: String(p.id),
            authorName: p.author_name,
            authorRole: p.author_role || 'student',
            topic: p.topic || 'Thảo luận tự do',
            content: p.content || '',
            createdAt: formatVietnamDateTime(p.created_at),
            attachments: Array.isArray(p.attachments) ? p.attachments : [],
            likes: Number(p.likes || 0),
            shares: Number(p.shares || 0),
            comments: cmtsByPost[String(p.id)] || [],
            source: 'supabase',
          }));
          const seenPost = new Set(mappedDbPosts.map((p) => String(p.id)));
          setCommunityPosts([
            ...mappedDbPosts,
            ...localPosts.filter((p) => !seenPost.has(String(p.id))),
          ]);
        }

        // Gộp bình luận đánh giá giáo viên từ Supabase (nếu bảng đã tạo)
        if (!revErr && Array.isArray(dbReviews) && dbReviews.length > 0) {
          const localTeachers = getTeachers();
          setTeachers(
            localTeachers.map((t) => {
              const liveRevs = dbReviews
                .filter((r) => String(r.teacher_id) === String(t.id))
                .map((r) => ({
                  id: r.id,
                  author: r.author_name,
                  rating: Number(r.rating || 5),
                  content: r.content,
                  createdAt: formatVietnamDateTime(r.created_at),
                  source: 'supabase',
                }));
              const seenRev = new Set(liveRevs.map((r) => String(r.id)));
              return {
                ...t,
                reviews: [...liveRevs, ...(t.reviews || []).filter((r) => !seenRev.has(String(r.id)))],
              };
            })
          );
        }
      } catch (err) {
        console.error('Lỗi tải dữ liệu SuperAdmin:', err);
        setAccounts(getLocalAccounts());
        setAccountsSource('local');
      }
    };

    fetchSupabaseAll();

    return subscribePlatformStore(() => {
      setCourses(getCourses());
      setTeachers(getTeachers());
      setCommunityPosts(getCommunityPosts());
    });
  }, [authorized]);

  const handleSuperAdminLogin = (e) => {
    e.preventDefault();
    if (
      loginEmail.trim().toLowerCase() === SUPER_ADMIN_CREDENTIALS.username &&
      loginPass === SUPER_ADMIN_CREDENTIALS.passcode
    ) {
      setSuperAdminSession(true);
      setAuthorized(true);
      setAuthError('');
    } else {
      setAuthError('Sai tài khoản hoặc mã khóa SuperAdmin! Chỉ quản trị tối cao mới có quyền truy cập.');
    }
  };

  const handleSuperAdminLogout = () => {
    setSuperAdminSession(false);
    if (localStorage.getItem('user_role') === 'super_admin') {
      localStorage.removeItem('user_id');
      localStorage.removeItem('user_name');
      localStorage.removeItem('user_email');
      localStorage.removeItem('user_role');
      window.dispatchEvent(new Event('onl-auth-updated'));
    }
    setAuthorized(false);
    setLoginEmail('');
    setLoginPass('');
  };

  // ================= 1. CRUD MÔN HỌC / DANH MỤC =================
  const handleAddSubject = async (e) => {
    e.preventDefault();
    if (!newSubject.trim()) return;
    const { data, error } = await supabase
      .from('subjects')
      .insert([{ name: newSubject.trim(), icon: 'BookOpen' }])
      .select();
    if (error) {
      alert('Lỗi thêm môn học: ' + error.message);
      return;
    }
    if (data?.[0]) {
      setSubjects((prev) => [...prev, data[0]]);
      setNewSubject('');
      flashBanner('✅ Đã thêm danh mục môn học mới!');
    }
  };

  const handleSaveSubjectEdit = async (id) => {
    if (!editingSubjectName.trim()) return;
    const { error } = await supabase
      .from('subjects')
      .update({ name: editingSubjectName.trim() })
      .eq('id', id);
    if (error) {
      alert('Lỗi sửa môn học: ' + error.message);
      return;
    }
    setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, name: editingSubjectName.trim() } : s)));
    setEditingSubjectId(null);
    flashBanner('✅ Đã cập nhật tên danh mục!');
  };

  const handleDeleteSubject = async (id) => {
    if (!window.confirm('Xác nhận xóa danh mục môn học này?')) return;
    const { error } = await supabase.from('subjects').delete().eq('id', id);
    if (!error) {
      setSubjects((prev) => prev.filter((s) => s.id !== id));
      flashBanner('🗑️ Đã xóa danh mục môn học!');
    }
  };

  // ================= 2. CRUD KHÓA HỌC (SUPABASE + CỤC BỘ) =================
  const handleSubmitCourse = async (e) => {
    e.preventDefault();
    if (!courseForm.title.trim()) return;

    const teacherObj = teachers.find((t) => t.id === courseForm.teacherId) || teachers[0];
    const isFree =
      courseForm.price.trim().toLowerCase() === 'miễn phí' || courseForm.price.trim() === '0';
    const editingTarget = editingCourseId
      ? courses.find((c) => String(c.id) === String(editingCourseId)) || null
      : null;

    await upsertCourseRecord(
      {
        ...courseForm,
        isFree,
        lessonsCount: Number(courseForm.lessonsCount) || 20,
        teacherId: teacherObj?.id || courseForm.teacherId,
        teacherName: teacherObj?.name || 'Giảng viên Onl-Learning',
        teacherAvatar: teacherObj?.avatar || '/images/teacher-1.jpg',
        description:
          courseForm.description.trim() ||
          `Khóa học ${courseForm.title} được biên soạn trực tiếp trên hệ thống Onl-Learning.`,
      },
      editingTarget
    );

    const refreshed = await fetchAllCoursesMerged();
    setCourses(refreshed.courses);
    setEditingCourseId(null);
    flashBanner(
      editingTarget
        ? '✅ Đã cập nhật thông tin khóa học!'
        : '✅ Đã thêm khóa học mới vào hệ thống!'
    );

    setCourseForm({
      title: '',
      subject: 'Toán Học',
      grade: 'Khối 12',
      teacherId: teachers[0]?.id || 'gv-1',
      cover: '/images/course-math.jpg',
      price: '590.000đ',
      lessonsCount: 30,
      duration: '24 giờ',
      rating: 4.9,
      description: '',
    });
  };

  const handleEditCourse = (c) => {
    setEditingCourseId(c.id);
    setCourseForm({
      title: c.title,
      subject: c.subject,
      grade: c.grade,
      teacherId: c.teacherId,
      cover: c.cover,
      price: c.price,
      lessonsCount: c.lessonsCount,
      duration: c.duration,
      rating: c.rating,
      description: c.description || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteCourse = async (courseId) => {
    if (!window.confirm('Xác nhận xóa khóa học này khỏi hệ thống?')) return;
    const target = courses.find((c) => String(c.id) === String(courseId));
    if (target) {
      await deleteCourseRecord(target);
    }
    const refreshed = await fetchAllCoursesMerged();
    setCourses(refreshed.courses);
    flashBanner('🗑️ Đã xóa khóa học!');
  };

  // ================= 3. CRUD GIÁO VIÊN & BÀI GIẢNG RIÊNG =================
  const handleSubmitTeacher = (e) => {
    e.preventDefault();
    if (!teacherForm.name.trim()) return;

    if (editingTeacherId) {
      const updated = teachers.map((t) =>
        t.id === editingTeacherId ? { ...t, ...teacherForm } : t
      );
      saveTeachers(updated);
      setTeachers(updated);
      setEditingTeacherId(null);
      flashBanner('✅ Đã cập nhật hồ sơ giáo viên!');
    } else {
      const newTeacher = {
        id: `gv-${Date.now()}`,
        ...teacherForm,
        studentsCount: 0,
        rating: 5.0,
        achievements: ['Giảng viên chính thức tại Onl-Learning'],
        lessons: [],
        reviews: [],
      };
      const updated = [...teachers, newTeacher];
      saveTeachers(updated);
      setTeachers(updated);
      flashBanner('✅ Đã thêm giáo viên mới lên Trang Chủ!');
    }

    setTeacherForm({
      name: '',
      roleTitle: '',
      subject: 'Toán Học',
      specialty: '',
      experience: '8 năm kinh nghiệm',
      avatar: '/images/teacher-1.jpg',
      bio: '',
    });
  };

  const handleAddLessonToTeacher = (e) => {
    e.preventDefault();
    if (!newLessonTitle.trim()) return;
    const newLec = {
      id: `lec-${Date.now()}`,
      title: newLessonTitle.trim(),
      duration: newLessonDuration.trim() || '45 phút',
      level: 'Chuyên đề mới',
      views: 1,
      summary: 'Bài giảng cập nhật từ SuperAdmin Onl-Learning.',
      documentName: 'Tai_lieu_kem_theo.pdf',
    };
    const updated = teachers.map((t) =>
      t.id === newLessonTeacherId ? { ...t, lessons: [newLec, ...(t.lessons || [])] } : t
    );
    saveTeachers(updated);
    setTeachers(updated);
    setNewLessonTitle('');
    flashBanner('✅ Đã thêm bài giảng mới cho giáo viên!');
  };

  const handleDeleteTeacher = (tId) => {
    if (!window.confirm('Xác nhận xóa giáo viên này?')) return;
    const updated = teachers.filter((t) => t.id !== tId);
    saveTeachers(updated);
    setTeachers(updated);
    flashBanner('🗑️ Đã xóa giáo viên!');
  };

  const handleDeleteTeacherReview = async (teacherId, revId) => {
    const targetTeacher = teachers.find((t) => t.id === teacherId);
    const targetRev = (targetTeacher?.reviews || []).find((r) => r.id === revId);
    if (targetRev?.source === 'supabase') {
      await supabase.from('teacher_reviews').delete().eq('id', revId);
    }

    const updatedLocal = getTeachers().map((t) =>
      t.id === teacherId
        ? { ...t, reviews: (t.reviews || []).filter((r) => r.id !== revId) }
        : t
    );
    saveTeachers(updatedLocal);
    setTeachers((prev) =>
      prev.map((t) =>
        t.id === teacherId
          ? { ...t, reviews: (t.reviews || []).filter((r) => r.id !== revId) }
          : t
      )
    );
    flashBanner('🗑️ Đã xóa bình luận đánh giá trên hồ sơ giáo viên!');
  };

  // ================= 4. CRUD TÀI KHOẢN (GIÁO VIÊN & HỌC SINH) =================
  const handleSaveAccount = async (e) => {
    e.preventDefault();
    if (!accountForm.full_name.trim() || !accountForm.email.trim()) return;

    if (accountsSource === 'supabase') {
      try {
        const baseAcc = {
          full_name: accountForm.full_name.trim(),
          email: accountForm.email.trim(),
          phone_number: accountForm.phone_number.trim() || null,
          role: accountForm.role,
        };
        const extAcc = accountForm.password_hash?.trim()
          ? { ...baseAcc, password_hash: accountForm.password_hash.trim() }
          : baseAcc;

        if (editingAccountId) {
          let { error } = await supabase.from('users').update(extAcc).eq('id', editingAccountId);
          if (error && /password_hash|column/i.test(error.message || '')) {
            const retry = await supabase.from('users').update(baseAcc).eq('id', editingAccountId);
            error = retry.error;
          }
          if (error) throw error;
          setAccounts((prev) =>
            prev.map((u) => (u.id === editingAccountId ? { ...u, ...baseAcc } : u))
          );
          setEditingAccountId(null);
          flashBanner('✅ Đã cập nhật tài khoản trên Supabase!');
        } else {
          let { data, error } = await supabase.from('users').insert([extAcc]).select();
          if (error && /password_hash|column/i.test(error.message || '')) {
            const retry = await supabase.from('users').insert([baseAcc]).select();
            data = retry.data;
            error = retry.error;
          }
          if (error) throw error;
          if (data?.[0]) setAccounts((prev) => [data[0], ...prev]);
          flashBanner('✅ Đã tạo tài khoản mới trên Supabase!');
        }
      } catch (err) {
        alert('Lỗi lưu tài khoản: ' + err.message);
        return;
      }
    } else {
      if (editingAccountId) {
        const updated = accounts.map((u) =>
          u.id === editingAccountId ? { ...u, ...accountForm } : u
        );
        saveLocalAccounts(updated);
        setAccounts(updated);
        setEditingAccountId(null);
        flashBanner('✅ Đã cập nhật tài khoản!');
      } else {
        const updated = [{ id: `acc-${Date.now()}`, ...accountForm }, ...accounts];
        saveLocalAccounts(updated);
        setAccounts(updated);
        flashBanner('✅ Đã thêm tài khoản mới!');
      }
    }

    setAccountForm({ full_name: '', email: '', phone_number: '', role: 'student', password_hash: '' });
  };

  const handleDeleteAccount = async (accId) => {
    if (!window.confirm('Xác nhận xóa tài khoản này?')) return;
    if (accountsSource === 'supabase') {
      const { error } = await supabase.from('users').delete().eq('id', accId);
      if (error) {
        alert('Không thể xóa (có thể do ràng buộc dữ liệu lớp/bài thi): ' + error.message);
        return;
      }
      setAccounts((prev) => prev.filter((u) => u.id !== accId));
    } else {
      const updated = accounts.filter((u) => u.id !== accId);
      saveLocalAccounts(updated);
      setAccounts(updated);
    }
    flashBanner('🗑️ Đã xóa tài khoản!');
  };

  // ================= 5. SỬA / XÓA BÀI THI (EXAMS) =================
  const handleSaveExam = async (e) => {
    e.preventDefault();
    if (!editingExamId || !examForm.title.trim()) return;
    const { error } = await supabase
      .from('exams')
      .update({
        title: examForm.title.trim(),
        duration: Number(examForm.duration) || 45,
        grade: examForm.grade,
        is_public: examForm.is_public,
      })
      .eq('id', editingExamId);

    if (error) {
      alert('Lỗi sửa đề thi: ' + error.message);
      return;
    }

    setExams((prev) =>
      prev.map((ex) => (ex.id === editingExamId ? { ...ex, ...examForm } : ex))
    );
    setEditingExamId(null);
    flashBanner('✅ Đã cập nhật thông tin đề thi!');
  };

  const handleDeleteExam = async (examId) => {
    if (!window.confirm('Xác nhận xóa đề thi này khỏi Supabase?')) return;
    const { error } = await supabase.from('exams').delete().eq('id', examId);
    if (error) {
      alert('Lỗi xóa đề thi: ' + error.message);
      return;
    }
    setExams((prev) => prev.filter((ex) => ex.id !== examId));
    flashBanner('🗑️ Đã xóa đề thi!');
  };

  // ================= 6. KIỂM DUYỆT CỘNG ĐỒNG (SUPABASE + CỤC BỘ) =================
  const handleDeleteCommunityPost = async (postId) => {
    if (!window.confirm('Xác nhận xóa bài viết này khỏi Cộng đồng?')) return;
    const target = communityPosts.find((p) => String(p.id) === String(postId));
    if (target?.source === 'supabase') {
      await supabase.from('community_posts').delete().eq('id', postId);
    } else {
      saveCommunityPosts(getCommunityPosts().filter((p) => String(p.id) !== String(postId)));
    }
    setCommunityPosts((prev) => prev.filter((p) => String(p.id) !== String(postId)));
    flashBanner('🗑️ Đã xóa bài viết khỏi trang Cộng đồng!');
  };

  const handleDeleteCommunityComment = async (postId, cmtId) => {
    if (!window.confirm('Xác nhận xóa bình luận này?')) return;
    const targetPost = communityPosts.find((p) => String(p.id) === String(postId));
    const targetCmt = (targetPost?.comments || []).find((c) => String(c.id) === String(cmtId));
    if (targetCmt?.source === 'supabase' || targetPost?.source === 'supabase') {
      await supabase.from('community_comments').delete().eq('id', cmtId);
    } else {
      const updatedLocal = getCommunityPosts().map((p) =>
        String(p.id) === String(postId)
          ? { ...p, comments: (p.comments || []).filter((c) => String(c.id) !== String(cmtId)) }
          : p
      );
      saveCommunityPosts(updatedLocal);
    }
    setCommunityPosts((prev) =>
      prev.map((p) =>
        String(p.id) === String(postId)
          ? { ...p, comments: (p.comments || []).filter((c) => String(c.id) !== String(cmtId)) }
          : p
      )
    );
    flashBanner('🗑️ Đã xóa bình luận vi phạm!');
  };

  // =========================================================================
  // MÀN HÌNH KHÓA: CHỈ SUPERADMIN MỚI ĐƯỢC VÀO
  // =========================================================================
  if (!authorized) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#255456] via-[#007575] to-[#008B8B] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-[#7FFFD4]/40">
          <div className="bg-[#255456] p-7 text-center text-white space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-white/10 border border-[#7FFFD4]/40 flex items-center justify-center mx-auto mb-2">
              <Lock size={30} className="text-[#7FFFD4]" />
            </div>
            <h1 className="text-2xl font-black">Cổng Quản Trị SuperAdmin</h1>
            <p className="text-xs text-[#AFEEEE]">
              Khu vực hạn chế — Chỉ quản trị viên tối cao mới có quyền truy cập và chỉnh sửa toàn bộ hệ thống Onl-Learning.
            </p>
          </div>

          <form onSubmit={handleSuperAdminLogin} className="p-7 space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#255456] mb-1">Email SuperAdmin *</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="superadmin@onl-learning.vn"
                className="w-full px-4 py-3 rounded-xl border border-[#5F9EA0]/40 focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#255456] mb-1">Mã bảo mật (Passcode) *</label>
              <input
                type="password"
                required
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
                placeholder="Nhập mã bảo mật SuperAdmin..."
                className="w-full px-4 py-3 rounded-xl border border-[#5F9EA0]/40 focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none text-sm"
              />
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-bold">
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="w-full bg-[#008B8B] hover:bg-[#006D5B] text-white font-black py-3.5 rounded-xl shadow-md transition-colors"
            >
              Xác Thực & Vào Quản Trị
            </button>

            <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-xl p-3 text-[11px] text-[#367588] space-y-1">
              <p className="font-bold text-[#255456]">Thông tin test SuperAdmin mặc định:</p>
              <p>Email: <code className="font-mono font-bold text-[#007575]">{SUPER_ADMIN_CREDENTIALS.username}</code></p>
              <p>Mã bảo mật: <code className="font-mono font-bold text-[#007575]">{SUPER_ADMIN_CREDENTIALS.passcode}</code></p>
            </div>

            <Link
              to="/"
              className="block text-center text-xs font-bold text-[#367588] hover:text-[#008B8B] pt-1"
            >
              ← Quay về Trang Chủ Onl-Learning
            </Link>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // GIAO DIỆN QUẢN TRỊ TỐI CAO (6 TAB TOÀN QUYỀN)
  // =========================================================================
  const tabs = [
    { id: 'subjects', label: `Danh mục (${subjects.length})`, icon: Layers },
    { id: 'courses', label: `Khóa học (${courses.length})`, icon: BookOpen },
    { id: 'teachers', label: `Giáo viên (${teachers.length})`, icon: GraduationCap },
    { id: 'accounts', label: `Tài khoản (${accounts.length})`, icon: Users },
    { id: 'exams', label: `Đề thi (${exams.length})`, icon: FileText },
    { id: 'community', label: `Cộng đồng (${communityPosts.length})`, icon: MessageSquare },
    { id: 'appearance', label: 'Giao Diện & Font', icon: Palette },
  ];

  return (
    <div className="min-h-screen bg-[#F4FAFA] pb-16">
      <div className="max-w-[1400px] mx-auto px-4 lg:px-6 pt-6 space-y-6">
        {/* HEADER TỐI CAO */}
        <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#367588] rounded-3xl p-6 md:p-8 text-white shadow-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-black flex items-center gap-3">
              <ShieldAlert size={34} className="text-[#7FFFD4] shrink-0" />
              BẢNG ĐIỀU KHIỂN SUPER ADMIN — ONL-LEARNING
            </h1>
            <p className="mt-1.5 text-sm text-[#AFEEEE]">
              Toàn quyền thêm / sửa / xóa danh mục, khóa học, giáo viên, bài thi, tài khoản và kiểm duyệt bài viết / bình luận cộng đồng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('appearance')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-sm transition-all whitespace-nowrap shadow-sm ${
                activeTab === 'appearance'
                  ? 'bg-[#7FFFD4] text-[#255456] ring-2 ring-white'
                  : 'bg-[#7FFFD4]/90 hover:bg-[#7FFFD4] text-[#255456]'
              }`}
            >
              <Palette size={16} /> Điều Chỉnh Giao Diện
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 border border-white/25 text-white px-4 py-2.5 rounded-xl font-bold text-sm transition-colors whitespace-nowrap"
            >
              <ArrowLeft size={16} /> Về Trang Chủ
            </Link>
            <button
              onClick={handleSuperAdminLogout}
              className="inline-flex items-center gap-2 bg-red-500/90 hover:bg-red-600 text-white px-4 py-2.5 rounded-xl font-bold text-sm transition-colors whitespace-nowrap"
            >
              <LogOut size={16} /> Khóa & Đăng Xuất
            </button>
          </div>
        </div>

        {statusBanner && (
          <div className="bg-[#7FFFD4]/30 border border-[#20B2AA] text-[#006D5B] px-5 py-3 rounded-2xl font-bold text-sm flex items-center gap-2">
            <CheckCircle size={18} /> {statusBanner}
          </div>
        )}

        {/* THANH CHỌN TAB CHỨC NĂNG */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-bold whitespace-nowrap transition-all ${
                  active
                    ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-md'
                    : 'bg-white text-[#255456] border-[#AFEEEE] hover:border-[#00CED1] hover:bg-[#AFEEEE]/30'
                }`}
              >
                <Icon size={16} /> {tab.label}
              </button>
            );
          })}
        </div>

        {/* ============================================================== */}
        {/* TAB 1: QUẢN LÝ DANH MỤC / MÔN HỌC (SUPABASE)                   */}
        {/* ============================================================== */}
        {activeTab === 'subjects' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleAddSubject} className="bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm h-fit space-y-4">
              <h2 className="text-lg font-black text-[#255456] flex items-center gap-2 border-b border-[#AFEEEE]/60 pb-3">
                <Plus className="text-[#008B8B]" /> Thêm Danh Mục Môn Học
              </h2>
              <input
                type="text"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="VD: Sinh Học, Lịch Sử, ĐGNL..."
                className="w-full p-3 border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none text-sm"
              />
              <button
                type="submit"
                className="w-full bg-[#008B8B] hover:bg-[#006D5B] text-white font-bold py-3 rounded-xl flex justify-center items-center gap-2"
              >
                <Save size={18} /> Lưu Danh Mục
              </button>
            </form>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm">
              <h2 className="text-lg font-black text-[#255456] mb-4 border-b border-[#AFEEEE]/60 pb-3">
                Danh sách danh mục môn học trên Supabase
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {subjects.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex justify-between items-center p-3.5 border border-[#AFEEEE]/70 rounded-xl bg-[#F4FAFA]"
                  >
                    {editingSubjectId === sub.id ? (
                      <div className="flex items-center gap-2 flex-1 mr-2">
                        <input
                          type="text"
                          value={editingSubjectName}
                          onChange={(e) => setEditingSubjectName(e.target.value)}
                          className="flex-1 px-3 py-1.5 bg-white border border-[#008B8B] rounded-lg text-sm font-bold outline-none"
                        />
                        <button
                          onClick={() => handleSaveSubjectEdit(sub.id)}
                          className="px-3 py-1.5 bg-[#008B8B] text-white rounded-lg text-xs font-bold"
                        >
                          Lưu
                        </button>
                        <button
                          onClick={() => setEditingSubjectId(null)}
                          className="p-1.5 text-gray-500 hover:text-red-500"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-3">
                          <div className="bg-[#AFEEEE]/60 p-2 rounded-lg text-[#007575]">
                            <BookOpen size={18} />
                          </div>
                          <span className="font-bold text-[#255456] text-sm">{sub.name}</span>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => {
                              setEditingSubjectId(sub.id);
                              setEditingSubjectName(sub.name);
                            }}
                            className="p-2 text-[#367588] hover:text-[#008B8B] bg-white rounded-lg border border-[#AFEEEE]"
                            title="Sửa tên danh mục"
                          >
                            <Edit size={15} />
                          </button>
                          <button
                            onClick={() => handleDeleteSubject(sub.id)}
                            className="p-2 text-gray-400 hover:text-red-600 bg-white rounded-lg border border-[#AFEEEE]"
                            title="Xóa danh mục"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2: THÊM / SỬA / XÓA KHÓA HỌC                               */}
        {/* ============================================================== */}
        {activeTab === 'courses' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleSubmitCourse} className="bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm h-fit space-y-3.5">
              <div className="flex items-center justify-between border-b border-[#AFEEEE]/60 pb-3">
                <h2 className="text-lg font-black text-[#255456]">
                  {editingCourseId ? 'Chỉnh Sửa Khóa Học' : 'Thêm Khóa Học Mới'}
                </h2>
                {editingCourseId && (
                  <button
                    type="button"
                    onClick={() => setEditingCourseId(null)}
                    className="text-xs font-bold text-red-500 hover:underline"
                  >
                    Hủy sửa
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                placeholder="Tên khóa học *"
                value={courseForm.title}
                onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm outline-none focus:border-[#008B8B]"
              />

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={courseForm.subject}
                  onChange={(e) => setCourseForm({ ...courseForm, subject: e.target.value })}
                  className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm bg-white"
                >
                  {COURSE_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select
                  value={courseForm.grade}
                  onChange={(e) => setCourseForm({ ...courseForm, grade: e.target.value })}
                  className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm bg-white"
                >
                  {COURSE_GRADES.filter((g) => g !== 'Tất cả khối').map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={courseForm.teacherId}
                  onChange={(e) => setCourseForm({ ...courseForm, teacherId: e.target.value })}
                  className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm bg-white"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                <select
                  value={courseForm.cover}
                  onChange={(e) => setCourseForm({ ...courseForm, cover: e.target.value })}
                  className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm bg-white"
                >
                  {COVER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Giá / Miễn phí"
                  value={courseForm.price}
                  onChange={(e) => setCourseForm({ ...courseForm, price: e.target.value })}
                  className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                />
                <input
                  type="number"
                  placeholder="Số bài"
                  value={courseForm.lessonsCount}
                  onChange={(e) => setCourseForm({ ...courseForm, lessonsCount: e.target.value })}
                  className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                />
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="5"
                  placeholder="Sao"
                  value={courseForm.rating}
                  onChange={(e) => setCourseForm({ ...courseForm, rating: e.target.value })}
                  className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                />
              </div>

              <textarea
                rows="3"
                placeholder="Mô tả chi tiết khóa học..."
                value={courseForm.description}
                onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm resize-none"
              />

              <button
                type="submit"
                className="w-full bg-[#008B8B] hover:bg-[#006D5B] text-white font-bold py-3 rounded-xl"
              >
                {editingCourseId ? 'Lưu Chỉnh Sửa Khóa Học' : '+ Thêm Khóa Học'}
              </button>
            </form>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm space-y-3">
              <h2 className="text-lg font-black text-[#255456] border-b border-[#AFEEEE]/60 pb-3">
                Danh sách tất cả khóa học ({courses.length})
              </h2>
              <div className="space-y-2.5 max-h-[620px] overflow-y-auto custom-scrollbar pr-1">
                {courses.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F4FAFA] border border-[#AFEEEE]/70"
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <img src={c.cover} alt={c.title} className="w-16 h-11 rounded-lg object-cover shrink-0" />
                      <div className="truncate">
                        <p className="font-bold text-sm text-[#255456] truncate">{c.title}</p>
                        <p className="text-xs text-gray-500">
                          {c.subject} • {c.grade} • {c.teacherName} • ⭐ {c.rating} • {c.price}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => handleEditCourse(c)}
                        className="p-2 bg-white text-[#008B8B] border border-[#AFEEEE] rounded-lg hover:bg-[#AFEEEE]/35"
                        title="Sửa khóa học"
                      >
                        <Edit size={15} />
                      </button>
                      <button
                        onClick={() => handleDeleteCourse(c.id)}
                        className="p-2 bg-white text-red-500 border border-[#AFEEEE] rounded-lg hover:bg-red-50"
                        title="Xóa khóa học"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: QUẢN LÝ GIÁO VIÊN & BÀI GIẢNG RIÊNG                     */}
        {/* ============================================================== */}
        {activeTab === 'teachers' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="space-y-5">
              <form onSubmit={handleSubmitTeacher} className="bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm space-y-3">
                <h2 className="text-lg font-black text-[#255456] border-b border-[#AFEEEE]/60 pb-3">
                  {editingTeacherId ? 'Sửa Hồ Sơ Giáo Viên' : 'Thêm Giáo Viên Mới'}
                </h2>
                <input
                  type="text"
                  required
                  placeholder="Họ tên giáo viên *"
                  value={teacherForm.name}
                  onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })}
                  className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                />
                <input
                  type="text"
                  placeholder="Chức danh (VD: Trưởng bộ môn Toán)"
                  value={teacherForm.roleTitle}
                  onChange={(e) => setTeacherForm({ ...teacherForm, roleTitle: e.target.value })}
                  className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Môn dạy"
                    value={teacherForm.subject}
                    onChange={(e) => setTeacherForm({ ...teacherForm, subject: e.target.value })}
                    className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                  />
                  <select
                    value={teacherForm.avatar}
                    onChange={(e) => setTeacherForm({ ...teacherForm, avatar: e.target.value })}
                    className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm bg-white"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={`/images/teacher-${n}.jpg`}>Ảnh chân dung #{n}</option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Chuyên môn nổi bật"
                  value={teacherForm.specialty}
                  onChange={(e) => setTeacherForm({ ...teacherForm, specialty: e.target.value })}
                  className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                />
                <textarea
                  rows="3"
                  placeholder="Tiểu sử & mô tả..."
                  value={teacherForm.bio}
                  onChange={(e) => setTeacherForm({ ...teacherForm, bio: e.target.value })}
                  className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm resize-none"
                />
                <button type="submit" className="w-full bg-[#008B8B] hover:bg-[#006D5B] text-white font-bold py-2.5 rounded-xl">
                  {editingTeacherId ? 'Lưu Hồ Sơ' : '+ Thêm Giáo Viên'}
                </button>
              </form>

              <form onSubmit={handleAddLessonToTeacher} className="bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm space-y-3">
                <h3 className="font-black text-[#255456] text-base">Thêm Bài Giảng Riêng Cho Giáo Viên</h3>
                <select
                  value={newLessonTeacherId}
                  onChange={(e) => setNewLessonTeacherId(e.target.value)}
                  className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm bg-white"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Tiêu đề bài giảng mới..."
                  value={newLessonTitle}
                  onChange={(e) => setNewLessonTitle(e.target.value)}
                  className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                />
                <input
                  type="text"
                  placeholder="Thời lượng (VD: 50 phút)"
                  value={newLessonDuration}
                  onChange={(e) => setNewLessonDuration(e.target.value)}
                  className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                />
                <button type="submit" className="w-full bg-[#367588] hover:bg-[#255456] text-white font-bold py-2.5 rounded-xl text-sm">
                  + Thêm Bài Giảng
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 space-y-4">
              {teachers.map((t) => (
                <div key={t.id} className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <img src={t.avatar} alt={t.name} className="w-14 h-14 rounded-2xl object-cover object-top border border-[#48D1CC]" />
                      <div>
                        <h3 className="font-black text-[#255456]">{t.name}</h3>
                        <p className="text-xs text-[#008B8B] font-bold">{t.subject} • {t.roleTitle}</p>
                        <p className="text-xs text-gray-500">{t.lessons?.length || 0} bài giảng • {t.reviews?.length || 0} bình luận đánh giá</p>
                      </div>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => {
                          setEditingTeacherId(t.id);
                          setTeacherForm({
                            name: t.name,
                            roleTitle: t.roleTitle,
                            subject: t.subject,
                            specialty: t.specialty,
                            experience: t.experience,
                            avatar: t.avatar,
                            bio: t.bio,
                          });
                        }}
                        className="p-2 bg-[#F4FAFA] text-[#008B8B] border border-[#AFEEEE] rounded-lg"
                      >
                        <Edit size={15} />
                      </button>
                      <button
                        onClick={() => handleDeleteTeacher(t.id)}
                        className="p-2 bg-red-50 text-red-500 rounded-lg"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {(t.reviews || []).length > 0 && (
                    <div className="bg-[#F4FAFA] rounded-xl p-3 space-y-2 border border-[#AFEEEE]/60">
                      <p className="text-[11px] font-black uppercase text-[#5F9EA0]">Bình luận trên hồ sơ giáo viên:</p>
                      {t.reviews.map((rev) => (
                        <div key={rev.id} className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg text-xs border border-[#AFEEEE]/50">
                          <span className="truncate">
                            <strong>{rev.author}</strong> (⭐{rev.rating}): {rev.content}
                          </span>
                          <button
                            onClick={() => handleDeleteTeacherReview(t.id, rev.id)}
                            className="text-red-500 hover:bg-red-50 p-1 rounded shrink-0"
                            title="Xóa bình luận"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 4: QUẢN LÝ TẤT CẢ TÀI KHOẢN GIÁO VIÊN & HỌC SINH          */}
        {/* ============================================================== */}
        {activeTab === 'accounts' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleSaveAccount} className="bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm h-fit space-y-3.5">
              <div className="flex items-center justify-between border-b border-[#AFEEEE]/60 pb-3">
                <h2 className="text-lg font-black text-[#255456]">
                  {editingAccountId ? 'Sửa Tài Khoản' : 'Thêm Tài Khoản Mới'}
                </h2>
                {editingAccountId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAccountId(null);
                      setAccountForm({ full_name: '', email: '', phone_number: '', role: 'student', password_hash: '' });
                    }}
                    className="text-xs font-bold text-red-500"
                  >
                    Hủy
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                placeholder="Họ và tên *"
                value={accountForm.full_name}
                onChange={(e) => setAccountForm({ ...accountForm, full_name: e.target.value })}
                className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email *"
                value={accountForm.email}
                onChange={(e) => setAccountForm({ ...accountForm, email: e.target.value })}
                className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
              />
              <input
                type="text"
                placeholder="Số điện thoại"
                value={accountForm.phone_number}
                onChange={(e) => setAccountForm({ ...accountForm, phone_number: e.target.value })}
                className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
              />
              <select
                value={accountForm.role}
                onChange={(e) => setAccountForm({ ...accountForm, role: e.target.value })}
                className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm bg-white font-bold text-[#255456]"
              >
                <option value="student">Học sinh (student)</option>
                <option value="teacher">Giáo viên (teacher)</option>
                <option value="super_admin">SuperAdmin (super_admin)</option>
              </select>
              <input
                type="text"
                placeholder={editingAccountId ? 'Đặt mật khẩu mới (bỏ trống nếu giữ nguyên)' : 'Mật khẩu đăng nhập (tùy chọn)'}
                value={accountForm.password_hash || ''}
                onChange={(e) => setAccountForm({ ...accountForm, password_hash: e.target.value })}
                className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
              />

              <button type="submit" className="w-full bg-[#008B8B] hover:bg-[#006D5B] text-white font-bold py-3 rounded-xl">
                {editingAccountId ? 'Lưu Cập Nhật Tài Khoản' : '+ Tạo Tài Khoản'}
              </button>
            </form>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm overflow-x-auto">
              <div className="flex items-center justify-between mb-4 border-b border-[#AFEEEE]/60 pb-3">
                <h2 className="text-lg font-black text-[#255456]">Tài khoản Học sinh & Giáo viên</h2>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#AFEEEE]/50 text-[#007575]">
                  Nguồn: {accountsSource === 'supabase' ? 'Supabase Database' : 'Dữ liệu cục bộ'}
                </span>
              </div>

              <table className="w-full text-left text-sm">
                <thead className="bg-[#F4FAFA] text-[#255456] border-b border-[#AFEEEE]">
                  <tr>
                    <th className="p-3 font-bold">Họ tên</th>
                    <th className="p-3 font-bold">Email / SĐT</th>
                    <th className="p-3 font-bold">Vai trò</th>
                    <th className="p-3 font-bold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((acc) => (
                    <tr key={acc.id} className="border-b border-gray-50 hover:bg-[#F4FAFA]">
                      <td className="p-3 font-bold text-[#255456]">{acc.full_name}</td>
                      <td className="p-3 text-xs text-gray-600">
                        <div>{acc.email || '—'}</div>
                        <div className="text-gray-400">{acc.phone_number || ''}</div>
                      </td>
                      <td className="p-3">
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                            acc.role === 'super_admin'
                              ? 'bg-[#255456] text-[#7FFFD4]'
                              : acc.role === 'teacher'
                              ? 'bg-[#ADD8E6]/60 text-[#255456]'
                              : 'bg-[#AFEEEE]/50 text-[#007575]'
                          }`}
                        >
                          {acc.role}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() => {
                              setEditingAccountId(acc.id);
                              setAccountForm({
                                full_name: acc.full_name || '',
                                email: acc.email || '',
                                phone_number: acc.phone_number || '',
                                role: acc.role || 'student',
                                password_hash: '',
                              });
                            }}
                            className="p-1.5 bg-white text-[#008B8B] border border-[#AFEEEE] rounded-lg"
                            title="Sửa tài khoản"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteAccount(acc.id)}
                            className="p-1.5 bg-white text-red-500 border border-[#AFEEEE] rounded-lg"
                            title="Xóa tài khoản"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 5: CHỈNH SỬA / XÓA ĐỀ THI (SUPABASE EXAMS)                 */}
        {/* ============================================================== */}
        {activeTab === 'exams' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleSaveExam} className="bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm h-fit space-y-4">
              <h2 className="text-lg font-black text-[#255456] border-b border-[#AFEEEE]/60 pb-3">
                Chỉnh Sửa Bài Thi
              </h2>
              {!editingExamId ? (
                <p className="text-sm text-gray-500">
                  Chọn nút <strong>Sửa</strong> ở một đề thi bên phải để chỉnh tiêu đề, thời gian, khối lớp hoặc chế độ công khai.
                </p>
              ) : (
                <>
                  <input
                    type="text"
                    required
                    value={examForm.title}
                    onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                    className="w-full p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm font-bold"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      value={examForm.duration}
                      onChange={(e) => setExamForm({ ...examForm, duration: e.target.value })}
                      className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                      placeholder="Phút"
                    />
                    <input
                      type="text"
                      value={examForm.grade}
                      onChange={(e) => setExamForm({ ...examForm, grade: e.target.value })}
                      className="p-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm"
                      placeholder="Khối lớp"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm font-bold text-[#255456]">
                    <input
                      type="checkbox"
                      checked={examForm.is_public}
                      onChange={(e) => setExamForm({ ...examForm, is_public: e.target.checked })}
                      className="accent-[#008B8B]"
                    />
                    Hiển thị ở Kho Đề Tự Do (Công khai)
                  </label>
                  <div className="flex gap-2">
                    <button type="submit" className="flex-1 bg-[#008B8B] text-white font-bold py-2.5 rounded-xl">
                      Lưu Đề Thi
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingExamId(null)}
                      className="px-4 py-2.5 border rounded-xl text-sm font-bold text-gray-500"
                    >
                      Hủy
                    </button>
                  </div>
                </>
              )}
            </form>

            <div className="lg:col-span-2 bg-white rounded-2xl border border-[#AFEEEE] p-6 shadow-sm space-y-3">
              <h2 className="text-lg font-black text-[#255456] border-b border-[#AFEEEE]/60 pb-3">
                Tất cả bài thi trên Supabase ({exams.length})
              </h2>
              {exams.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">Chưa có đề thi nào.</p>
              ) : (
                exams.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#F4FAFA] border border-[#AFEEEE]/70">
                    <div>
                      <p className="font-bold text-[#255456]">{ex.title}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {ex.subjects?.name || 'Chung'} • {ex.grade || 'Khối 10'} • {ex.duration} phút • {ex.total_questions} câu •{' '}
                        <span className={ex.is_public ? 'text-[#006D5B] font-bold' : 'text-gray-400'}>
                          {ex.is_public ? 'Công khai' : 'Riêng tư'}
                        </span>
                      </p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        onClick={() => {
                          setEditingExamId(ex.id);
                          setExamForm({
                            title: ex.title,
                            duration: ex.duration,
                            grade: ex.grade || 'Khối 10',
                            is_public: Boolean(ex.is_public),
                          });
                        }}
                        className="p-2 bg-white text-[#008B8B] border border-[#AFEEEE] rounded-lg"
                      >
                        <Edit size={15} />
                      </button>
                      <button
                        onClick={() => handleDeleteExam(ex.id)}
                        className="p-2 bg-white text-red-500 border border-[#AFEEEE] rounded-lg"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 6: KIỂM DUYỆT CỘNG ĐỒNG — XÓA BÀI POST & BÌNH LUẬN         */}
        {/* ============================================================== */}
        {activeTab === 'community' && (
          <div className="space-y-4">
            {communityPosts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#AFEEEE] p-12 text-center text-gray-500">
                Hiện không có bài viết nào trong Cộng đồng.
              </div>
            ) : (
              communityPosts.map((post) => (
                <div key={post.id} className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-[#255456]">{post.authorName}</span>
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#AFEEEE]/50 text-[#007575]">
                          {post.topic}
                        </span>
                        <span className="text-xs text-gray-400">{post.createdAt}</span>
                      </div>
                      <p className="text-sm text-gray-700 mt-2">{post.content}</p>
                      <p className="text-xs text-[#5F9EA0] mt-1 font-semibold">
                        ❤️ {post.likes || 0} thích • 💬 {post.comments?.length || 0} bình luận • 📎 {post.attachments?.length || 0} tệp đính kèm
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteCommunityPost(post.id)}
                      className="inline-flex items-center gap-1.5 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white px-4 py-2 rounded-xl font-bold text-xs transition-colors shrink-0"
                    >
                      <Trash2 size={14} /> Xóa Bài Viết
                    </button>
                  </div>

                  {/* Danh sách bình luận để SuperAdmin xóa từng bình luận */}
                  {(post.comments || []).length > 0 && (
                    <div className="bg-[#F4FAFA] rounded-xl p-3.5 border border-[#AFEEEE]/70 space-y-2">
                      <p className="text-[11px] font-black uppercase text-[#5F9EA0]">
                        Bình luận thuộc bài viết ({post.comments.length}):
                      </p>
                      {post.comments.map((cmt) => (
                        <div
                          key={cmt.id}
                          className="flex items-center justify-between gap-3 bg-white px-3.5 py-2.5 rounded-xl border border-[#AFEEEE]/60 text-xs"
                        >
                          <div>
                            <strong className="text-[#255456]">{cmt.authorName}</strong>{' '}
                            <span className="text-gray-400">({cmt.createdAt}):</span>{' '}
                            <span className="text-gray-700">{cmt.content}</span>
                          </div>
                          <button
                            onClick={() => handleDeleteCommunityComment(post.id, cmt.id)}
                            className="inline-flex items-center gap-1 text-red-500 hover:bg-red-50 px-2.5 py-1 rounded-lg font-bold shrink-0"
                          >
                            <Trash2 size={13} /> Xóa
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 7: ĐIỀU CHỈNH GIAO DIỆN & FONT CHỮ TOÀN HỆ THỐNG          */}
        {/* ============================================================== */}
        {activeTab === 'appearance' && <SuperAdminThemePanel onSaved={flashBanner} />}
      </div>
    </div>
  );
}
