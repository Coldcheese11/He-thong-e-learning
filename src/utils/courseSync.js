import { supabase } from '../supabaseClient';
import { getCourses, saveCourses } from '../data/platformStore';
import { getCourseSchoolName, setCourseSchoolLocal } from './schoolMeta';
import {
  DEFAULT_LESSON_MINUTES,
  getCourseTargetClasses,
  getLessonRequiredMinutes,
  getLessonTargetClasses,
  normalizeTargetClassesList,
  setCourseTargetClassesLocal,
  setLessonRequiredMinutesLocal,
  setLessonTargetClassesLocal,
} from './courseClassTarget';

const LOCAL_LESSONS_KEY = 'onl_learning_custom_lessons_v1';

export function formatBytes(bytes) {
  if (!bytes || Number.isNaN(Number(bytes))) return '';
  const num = Number(bytes);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function getLocalLessons() {
  try {
    const raw = localStorage.getItem(LOCAL_LESSONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalLessons(list) {
  try {
    localStorage.setItem(LOCAL_LESSONS_KEY, JSON.stringify(list));
  } catch (err) {
    console.error('Lỗi lưu bài giảng cục bộ:', err);
  }
}

export function mapDbCourseToUi(row) {
  return {
    id: String(row.id),
    title: row.title || 'Khóa học chưa đặt tên',
    subject: row.subject || 'Toán Học',
    grade: row.grade || 'Khối 12',
    targetClasses: getCourseTargetClasses(row),
    schoolName: getCourseSchoolName(row),
    teacherId: row.teacher_id || 'gv-1',
    teacherName: row.teacher_name || 'Giáo viên Onl-Learning',
    teacherAvatar: row.teacher_avatar || '/images/teacher-1.jpg',
    cover: row.cover_url || '/images/course-math.jpg',
    price: row.price || (row.is_free ? 'Miễn phí' : 'Liên hệ'),
    isFree: row.is_free !== undefined ? Boolean(row.is_free) : row.price === 'Miễn phí',
    duration: row.duration || '20 giờ',
    lessonsCount: Number(row.lessons_count || 0),
    rating: Number(row.rating || 5.0),
    ratingCount: Number(row.rating_count || 1),
    studentsCount: Number(row.students_count || 0),
    description: row.description || '',
    createdAt: row.created_at || '',
    source: 'supabase',
  };
}

export function mapDbLessonToUi(row) {
  const requiredMinutes = getLessonRequiredMinutes(row);
  return {
    id: String(row.id),
    course_id: row.course_id ? String(row.course_id) : '',
    teacher_id: row.teacher_id ? String(row.teacher_id) : '',
    teacher_name: row.teacher_name || 'Giáo viên Onl-Learning',
    title: row.title || 'Bài giảng chưa đặt tên',
    summary: row.summary || '',
    content: row.content || '',
    duration: row.duration || `${requiredMinutes} phút`,
    required_minutes: requiredMinutes,
    targetClasses: getLessonTargetClasses(row),
    target_classes: getLessonTargetClasses(row),
    level: row.level || 'Cơ bản',
    video_url: row.video_url || '',
    image_urls: Array.isArray(row.image_urls) ? row.image_urls : [],
    external_links: Array.isArray(row.external_links) ? row.external_links : [],
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    lesson_order: Number(row.lesson_order || 1),
    views: Number(row.views || 0),
    created_at: row.created_at || '',
    source: row.source || 'supabase',
  };
}

export async function fetchAllCoursesMerged() {
  const localCourses = getCourses().map((c) => ({
    ...c,
    schoolName: getCourseSchoolName(c),
    targetClasses: getCourseTargetClasses(c),
  }));
  try {
    const { data, error } = await supabase
      .from('courses')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      return { courses: localCourses, dbCourses: [], supabaseReady: false, error };
    }

    const dbMapped = (data || []).map(mapDbCourseToUi);
    const seen = new Set(dbMapped.map((c) => String(c.id)));
    const merged = [...dbMapped, ...localCourses.filter((c) => !seen.has(String(c.id)))];
    return { courses: merged, dbCourses: dbMapped, supabaseReady: true, error: null };
  } catch (error) {
    return { courses: localCourses, dbCourses: [], supabaseReady: false, error };
  }
}

export async function fetchCourseById(courseId) {
  const rawLocal = getCourses().find((c) => String(c.id) === String(courseId));
  const localMatch = rawLocal
    ? {
        ...rawLocal,
        schoolName: getCourseSchoolName(rawLocal),
        targetClasses: getCourseTargetClasses(rawLocal),
      }
    : null;
  try {
    const { data, error } = await supabase
      .from('courses')
      .select('*')
      .eq('id', courseId)
      .maybeSingle();
    if (!error && data) {
      return mapDbCourseToUi(data);
    }
  } catch {
    // Bỏ qua nếu courseId là id cục bộ dạng 'course-1' (không phải uuid)
  }
  return localMatch || null;
}

export async function fetchAllLessons() {
  const localLessons = getLocalLessons().map((l) => ({ ...mapDbLessonToUi(l), source: 'local' }));
  try {
    const { data, error } = await supabase
      .from('course_lessons')
      .select('*')
      .order('lesson_order', { ascending: true })
      .order('created_at', { ascending: false });

    if (error) {
      return { lessons: localLessons, supabaseReady: false, error };
    }

    const dbLessons = (data || []).map((r) => mapDbLessonToUi({ ...r, source: 'supabase' }));
    const seen = new Set(dbLessons.map((l) => String(l.id)));
    return {
      lessons: [...dbLessons, ...localLessons.filter((l) => !seen.has(String(l.id)))],
      supabaseReady: true,
      error: null,
    };
  } catch (error) {
    return { lessons: localLessons, supabaseReady: false, error };
  }
}

export async function fetchLessonsForCourse(courseId) {
  const localMatches = getLocalLessons()
    .filter((l) => String(l.course_id) === String(courseId))
    .map((l) => ({ ...mapDbLessonToUi(l), source: 'local' }));

  try {
    const { data, error } = await supabase
      .from('course_lessons')
      .select('*')
      .eq('course_id', String(courseId))
      .order('lesson_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) return localMatches;
    const dbMatches = (data || []).map((r) => mapDbLessonToUi({ ...r, source: 'supabase' }));
    const seen = new Set(dbMatches.map((l) => String(l.id)));
    return [...dbMatches, ...localMatches.filter((l) => !seen.has(String(l.id)))];
  } catch {
    return localMatches;
  }
}

export async function fetchLessonsForTeacher(teacherId, teacherName) {
  const matchTeacher = (l) => {
    const byId = teacherId && String(l.teacher_id || '') === String(teacherId);
    const byName =
      teacherName &&
      l.teacher_name &&
      l.teacher_name.trim().toLowerCase() === teacherName.trim().toLowerCase();
    return Boolean(byId || byName);
  };

  const localMatches = getLocalLessons()
    .filter(matchTeacher)
    .map((l) => ({ ...mapDbLessonToUi(l), source: 'local' }));

  try {
    const { data, error } = await supabase
      .from('course_lessons')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return localMatches;
    const dbMatches = (data || [])
      .map((r) => mapDbLessonToUi({ ...r, source: 'supabase' }))
      .filter(matchTeacher);
    const seen = new Set(dbMatches.map((l) => String(l.id)));
    return [...dbMatches, ...localMatches.filter((l) => !seen.has(String(l.id)))];
  } catch {
    return localMatches;
  }
}

export async function upsertCourseRecord(payload, editingCourse = null) {
  const cleanSchool = String(payload.schoolName || payload.school_name || '').trim();
  const cleanTargetClasses = normalizeTargetClassesList(
    payload.targetClasses ?? payload.target_classes ?? []
  );
  const baseDbPayload = {
    title: payload.title.trim(),
    subject: payload.subject || 'Toán Học',
    grade: payload.grade || 'Khối 12',
    teacher_id: payload.teacherId || localStorage.getItem('user_id') || 'gv-1',
    teacher_name: payload.teacherName || localStorage.getItem('user_name') || 'Giáo viên Onl-Learning',
    teacher_avatar: payload.teacherAvatar || '/images/teacher-1.jpg',
    cover_url: payload.cover || '/images/course-math.jpg',
    price: payload.isFree ? 'Miễn phí' : payload.price || '490.000đ',
    is_free: Boolean(payload.isFree),
    duration: payload.duration || '20 giờ',
    lessons_count: Number(payload.lessonsCount || 0),
    description: payload.description || '',
  };
  const dbPayloadWithExtras = {
    ...baseDbPayload,
    school_name: cleanSchool || null,
    target_classes: cleanTargetClasses,
  };
  const dbPayloadWithSchoolOnly = {
    ...baseDbPayload,
    school_name: cleanSchool || null,
  };

  // Thử lưu lên Supabase trước (có fallback tự động nếu các cột mới chưa được chạy SQL)
  try {
    if (editingCourse && editingCourse.source === 'supabase') {
      let { data, error } = await supabase
        .from('courses')
        .update(dbPayloadWithExtras)
        .eq('id', editingCourse.id)
        .select()
        .single();
      if (error && /target_classes|school_name|column|schema/i.test(error.message || '')) {
        const retry1 = await supabase
          .from('courses')
          .update(dbPayloadWithSchoolOnly)
          .eq('id', editingCourse.id)
          .select()
          .single();
        data = retry1.data;
        error = retry1.error;
        if (error && /school_name|column|schema/i.test(error.message || '')) {
          const retry2 = await supabase
            .from('courses')
            .update(baseDbPayload)
            .eq('id', editingCourse.id)
            .select()
            .single();
          data = retry2.data;
          error = retry2.error;
        }
      }
      if (!error && data) {
        setCourseSchoolLocal(data.id, cleanSchool);
        setCourseTargetClassesLocal(data.id, cleanTargetClasses);
        return {
          course: mapDbCourseToUi({
            ...data,
            school_name: data.school_name ?? cleanSchool,
            target_classes: Array.isArray(data.target_classes) ? data.target_classes : cleanTargetClasses,
          }),
          savedToSupabase: true,
        };
      }
    } else if (!editingCourse) {
      let { data, error } = await supabase
        .from('courses')
        .insert([dbPayloadWithExtras])
        .select()
        .single();
      if (error && /target_classes|school_name|column|schema/i.test(error.message || '')) {
        const retry1 = await supabase
          .from('courses')
          .insert([dbPayloadWithSchoolOnly])
          .select()
          .single();
        data = retry1.data;
        error = retry1.error;
        if (error && /school_name|column|schema/i.test(error.message || '')) {
          const retry2 = await supabase
            .from('courses')
            .insert([baseDbPayload])
            .select()
            .single();
          data = retry2.data;
          error = retry2.error;
        }
      }
      if (!error && data) {
        setCourseSchoolLocal(data.id, cleanSchool);
        setCourseTargetClassesLocal(data.id, cleanTargetClasses);
        return {
          course: mapDbCourseToUi({
            ...data,
            school_name: data.school_name ?? cleanSchool,
            target_classes: Array.isArray(data.target_classes) ? data.target_classes : cleanTargetClasses,
          }),
          savedToSupabase: true,
        };
      }
    }
  } catch {
    // Rơi xuống fallback localStorage bên dưới
  }

  // Fallback localStorage nếu bảng courses chưa tạo hoặc đang sửa khóa mẫu cục bộ
  const current = getCourses();
  if (editingCourse) {
    setCourseSchoolLocal(editingCourse.id, cleanSchool);
    setCourseTargetClassesLocal(editingCourse.id, cleanTargetClasses);
    const updated = current.map((c) =>
      String(c.id) === String(editingCourse.id)
        ? {
            ...c,
            title: baseDbPayload.title,
            subject: baseDbPayload.subject,
            grade: baseDbPayload.grade,
            targetClasses: cleanTargetClasses,
            schoolName: cleanSchool,
            teacherId: baseDbPayload.teacher_id,
            teacherName: baseDbPayload.teacher_name,
            teacherAvatar: baseDbPayload.teacher_avatar,
            cover: baseDbPayload.cover_url,
            price: baseDbPayload.price,
            isFree: baseDbPayload.is_free,
            duration: baseDbPayload.duration,
            lessonsCount: baseDbPayload.lessons_count,
            description: baseDbPayload.description,
          }
        : c
    );
    saveCourses(updated);
    return { course: updated.find((c) => String(c.id) === String(editingCourse.id)), savedToSupabase: false };
  }

  const localNew = {
    id: `course-custom-${Date.now()}`,
    title: baseDbPayload.title,
    subject: baseDbPayload.subject,
    grade: baseDbPayload.grade,
    targetClasses: cleanTargetClasses,
    schoolName: cleanSchool,
    teacherId: baseDbPayload.teacher_id,
    teacherName: baseDbPayload.teacher_name,
    teacherAvatar: baseDbPayload.teacher_avatar,
    cover: baseDbPayload.cover_url,
    price: baseDbPayload.price,
    isFree: baseDbPayload.is_free,
    duration: baseDbPayload.duration,
    lessonsCount: baseDbPayload.lessons_count,
    rating: 5.0,
    ratingCount: 1,
    studentsCount: 0,
    description: baseDbPayload.description,
    chapters: [],
    source: 'local',
  };
  setCourseSchoolLocal(localNew.id, cleanSchool);
  setCourseTargetClassesLocal(localNew.id, cleanTargetClasses);
  saveCourses([localNew, ...current]);
  return { course: localNew, savedToSupabase: false };
}

export async function deleteCourseRecord(course) {
  if (course.source === 'supabase') {
    await supabase.from('courses').delete().eq('id', course.id);
    await supabase.from('course_lessons').delete().eq('course_id', String(course.id));
  }
  const current = getCourses();
  if (current.some((c) => String(c.id) === String(course.id))) {
    saveCourses(current.filter((c) => String(c.id) !== String(course.id)));
  }
}

export async function upsertLessonRecord(payload, editingLesson = null) {
  const requiredMinutes = Math.max(
    1,
    Math.round(Number(payload.required_minutes ?? payload.requiredMinutes) || DEFAULT_LESSON_MINUTES)
  );
  const cleanTargetClasses = normalizeTargetClassesList(
    payload.target_classes ?? payload.targetClasses ?? []
  );
  const baseDbPayload = {
    course_id: payload.course_id ? String(payload.course_id) : null,
    teacher_id: payload.teacher_id || localStorage.getItem('user_id') || 'gv-1',
    teacher_name: payload.teacher_name || localStorage.getItem('user_name') || 'Giáo viên Onl-Learning',
    title: payload.title.trim(),
    summary: payload.summary || '',
    content: payload.content || '',
    duration: payload.duration || `${requiredMinutes} phút`,
    level: payload.level || 'Cơ bản',
    video_url: payload.video_url || '',
    image_urls: Array.isArray(payload.image_urls) ? payload.image_urls : [],
    external_links: Array.isArray(payload.external_links) ? payload.external_links : [],
    attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
    lesson_order: Number(payload.lesson_order || 1),
  };
  const dbPayloadWithExtras = {
    ...baseDbPayload,
    required_minutes: requiredMinutes,
    target_classes: cleanTargetClasses,
  };

  try {
    if (editingLesson && editingLesson.source === 'supabase') {
      let { data, error } = await supabase
        .from('course_lessons')
        .update(dbPayloadWithExtras)
        .eq('id', editingLesson.id)
        .select()
        .single();
      if (error && /target_classes|required_minutes|column|schema/i.test(error.message || '')) {
        const retry = await supabase
          .from('course_lessons')
          .update(baseDbPayload)
          .eq('id', editingLesson.id)
          .select()
          .single();
        data = retry.data;
        error = retry.error;
      }
      if (!error && data) {
        setLessonTargetClassesLocal(data.id, cleanTargetClasses);
        setLessonRequiredMinutesLocal(data.id, requiredMinutes);
        return {
          lesson: mapDbLessonToUi({
            ...data,
            required_minutes: data.required_minutes ?? requiredMinutes,
            target_classes: Array.isArray(data.target_classes) ? data.target_classes : cleanTargetClasses,
          }),
          savedToSupabase: true,
        };
      }
    } else if (!editingLesson) {
      let { data, error } = await supabase
        .from('course_lessons')
        .insert([dbPayloadWithExtras])
        .select()
        .single();
      if (error && /target_classes|required_minutes|column|schema/i.test(error.message || '')) {
        const retry = await supabase
          .from('course_lessons')
          .insert([baseDbPayload])
          .select()
          .single();
        data = retry.data;
        error = retry.error;
      }
      if (!error && data) {
        setLessonTargetClassesLocal(data.id, cleanTargetClasses);
        setLessonRequiredMinutesLocal(data.id, requiredMinutes);
        return {
          lesson: mapDbLessonToUi({
            ...data,
            required_minutes: data.required_minutes ?? requiredMinutes,
            target_classes: Array.isArray(data.target_classes) ? data.target_classes : cleanTargetClasses,
          }),
          savedToSupabase: true,
        };
      }
    }
  } catch {
    // Fallback local
  }

  const current = getLocalLessons();
  if (editingLesson) {
    setLessonTargetClassesLocal(editingLesson.id, cleanTargetClasses);
    setLessonRequiredMinutesLocal(editingLesson.id, requiredMinutes);
    const updated = current.map((l) =>
      String(l.id) === String(editingLesson.id)
        ? { ...l, ...dbPayloadWithExtras, targetClasses: cleanTargetClasses, source: 'local' }
        : l
    );
    saveLocalLessons(updated);
    return { lesson: updated.find((l) => String(l.id) === String(editingLesson.id)), savedToSupabase: false };
  }

  const localNew = {
    id: `lesson-local-${Date.now()}`,
    ...dbPayloadWithExtras,
    targetClasses: cleanTargetClasses,
    views: 0,
    created_at: new Date().toISOString(),
    source: 'local',
  };
  setLessonTargetClassesLocal(localNew.id, cleanTargetClasses);
  setLessonRequiredMinutesLocal(localNew.id, requiredMinutes);
  saveLocalLessons([localNew, ...current]);
  return { lesson: localNew, savedToSupabase: false };
}

export async function deleteLessonRecord(lesson) {
  if (lesson.source === 'supabase') {
    await supabase.from('course_lessons').delete().eq('id', lesson.id);
  }
  const current = getLocalLessons();
  if (current.some((l) => String(l.id) === String(lesson.id))) {
    saveLocalLessons(current.filter((l) => String(l.id) !== String(lesson.id)));
  }
}

export async function uploadMediaFile(file, folder = 'lectures') {
  const ext = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin';
  const safeBase = file.name
    .replace(/\.[^/.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 40);
  const path = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${safeBase}.${ext}`;

  const { error } = await supabase.storage
    .from('class_documents')
    .upload(path, file, { upsert: true });

  if (!error) {
    const { data } = supabase.storage.from('class_documents').getPublicUrl(path);
    return {
      name: file.name,
      url: data.publicUrl,
      size: formatBytes(file.size),
      type: file.type || 'application/octet-stream',
    };
  }

  // Fallback DataURL nếu bucket chưa bật quyền tải lên (chỉ dùng cho file <= 2MB)
  if (file.size <= 2 * 1024 * 1024) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    return {
      name: file.name,
      url: dataUrl,
      size: formatBytes(file.size),
      type: file.type || 'application/octet-stream',
    };
  }

  throw new Error(`Không thể tải lên tệp "${file.name}": ${error.message}`);
}
