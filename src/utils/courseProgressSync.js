import { supabase } from '../supabaseClient';
import {
  DEFAULT_LESSON_MINUTES,
  getLessonRequiredMinutes,
  canonicalClassKey,
} from './courseClassTarget';

const LOCAL_PROGRESS_KEY = 'onl_course_lesson_progress_v1';
export const COURSE_PROGRESS_EVENT = 'onl-course-progress-updated';

export function getActiveLearnerIdentity() {
  const uid = localStorage.getItem('user_id');
  const name = localStorage.getItem('user_name') || localStorage.getItem('guest_student_name') || 'Học sinh';
  const studentClass = localStorage.getItem('user_class') || localStorage.getItem('guest_student_class') || '';
  const school = localStorage.getItem('user_school') || localStorage.getItem('guest_student_school') || '';

  if (uid && uid.trim()) {
    return {
      studentId: uid.trim(),
      studentName: name.trim() || 'Học sinh',
      studentClass: studentClass.trim(),
      studentSchool: school.trim(),
      isLoggedIn: true,
    };
  }

  let guestId = localStorage.getItem('onl_guest_learner_id');
  if (!guestId) {
    guestId = `guest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      localStorage.setItem('onl_guest_learner_id', guestId);
    } catch {
      // ignore
    }
  }
  return {
    studentId: guestId,
    studentName: name.trim() || 'Học sinh tự do',
    studentClass: studentClass.trim(),
    studentSchool: school.trim(),
    isLoggedIn: false,
  };
}

export function formatMmSs(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const remSec = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(remSec)}`;
  return `${pad(mins)}:${pad(remSec)}`;
}

export function formatRemainingTime(remainingSeconds, { compact = false } = {}) {
  const sec = Math.max(0, Math.ceil(Number(remainingSeconds) || 0));
  if (sec <= 0) return 'Đã đủ thời lượng';
  if (sec < 60) return compact ? 'Còn <1 phút' : `Còn ${sec} giây`;

  const totalMins = Math.floor(sec / 60);
  const remSec = sec % 60;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;

  if (hrs > 0) {
    if (mins === 0) return `Còn ${hrs} giờ`;
    return `Còn ${hrs} giờ ${mins} phút`;
  }
  if (compact || remSec === 0) {
    return `Còn ${Math.ceil(sec / 60)} phút`;
  }
  return `Còn ${mins} phút ${remSec} giây`;
}

export function formatMinutesShort(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  if (sec === 0) return '0 phút';
  if (sec < 60) return `${sec} giây`;
  const mins = Math.floor(sec / 60);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs > 0) return remMins > 0 ? `${hrs}g ${remMins}p` : `${hrs} giờ`;
  return `${mins} phút`;
}

/**
 * Tính % tiến độ và trạng thái hoàn thành của 1 bài giảng:
 *  - Yêu cầu thời lượng học tối thiểu (mặc định 20 phút = 1200 giây)
 *  - Nếu bài giảng có video: phải xem đạt >= 85% video (hoặc kết thúc video khi đã tích lũy đủ thời gian)
 */
export function computeLessonProgressMetrics({
  watchedSeconds = 0,
  requiredSeconds = DEFAULT_LESSON_MINUTES * 60,
  hasVideo = false,
  videoWatchedSeconds = 0,
  videoDurationSeconds = 0,
  videoPercent = 0,
  videoCompleted = false,
}) {
  const reqSec = Math.max(60, Math.round(Number(requiredSeconds) || DEFAULT_LESSON_MINUTES * 60));
  const wSec = Math.max(0, Math.floor(Number(watchedSeconds) || 0));
  const timePercent = Math.min(100, Math.round((wSec / reqSec) * 100));

  let vPct = Math.max(0, Math.min(100, Math.round(Number(videoPercent) || 0)));
  let vCompleted = Boolean(videoCompleted);

  if (hasVideo) {
    if (videoDurationSeconds > 0) {
      const calcPct = Math.min(100, Math.round((Number(videoWatchedSeconds || 0) / videoDurationSeconds) * 100));
      vPct = Math.max(vPct, calcPct);
    }
    if (vPct >= 85) {
      vCompleted = true;
      if (vPct > 95) vPct = 100;
    }
  } else {
    vPct = 0;
    vCompleted = false;
  }

  let progressPercent = timePercent;
  let isCompleted = wSec >= reqSec;

  if (hasVideo) {
    // Kết hợp 50% thời gian học (20p) + 50% tiến độ xem video
    const combined = Math.round(timePercent * 0.5 + vPct * 0.5);
    if (wSec >= reqSec && vCompleted) {
      progressPercent = 100;
      isCompleted = true;
    } else {
      progressPercent = Math.min(98, combined);
      isCompleted = false;
    }
  } else if (isCompleted) {
    progressPercent = 100;
  }

  return {
    watchedSeconds: wSec,
    requiredSeconds: reqSec,
    remainingSeconds: Math.max(0, reqSec - wSec),
    timePercent,
    hasVideo: Boolean(hasVideo),
    videoWatchedSeconds: Math.max(0, Math.floor(Number(videoWatchedSeconds) || 0)),
    videoDurationSeconds: Math.max(0, Math.floor(Number(videoDurationSeconds) || 0)),
    videoPercent: vPct,
    videoCompleted: vCompleted,
    progressPercent,
    isCompleted,
  };
}

function readLocalRecords() {
  try {
    const raw = localStorage.getItem(LOCAL_PROGRESS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalRecords(records) {
  try {
    localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(records));
  } catch {
    // ignore quota errors
  }
}

function mergeTwoRecords(a, b) {
  if (!a) return b;
  if (!b) return a;
  const watchedSeconds = Math.max(Number(a.watched_seconds || 0), Number(b.watched_seconds || 0));
  const requiredSeconds = Number(b.required_seconds || a.required_seconds || DEFAULT_LESSON_MINUTES * 60);
  const hasVideo = Boolean(a.has_video || b.has_video);
  const videoWatchedSeconds = Math.max(
    Number(a.video_watched_seconds || 0),
    Number(b.video_watched_seconds || 0)
  );
  const videoDurationSeconds = Math.max(
    Number(a.video_duration_seconds || 0),
    Number(b.video_duration_seconds || 0)
  );
  const videoPercent = Math.max(Number(a.video_percent || 0), Number(b.video_percent || 0));
  const videoCompleted = Boolean(a.video_completed || b.video_completed);

  const metrics = computeLessonProgressMetrics({
    watchedSeconds,
    requiredSeconds,
    hasVideo,
    videoWatchedSeconds,
    videoDurationSeconds,
    videoPercent,
    videoCompleted,
  });

  const latestTime =
    new Date(b.last_accessed_at || 0).getTime() >= new Date(a.last_accessed_at || 0).getTime()
      ? b.last_accessed_at
      : a.last_accessed_at;

  return {
    ...a,
    ...b,
    student_name: b.student_name || a.student_name || 'Học sinh',
    student_class: b.student_class || a.student_class || '',
    student_school: b.student_school || a.student_school || '',
    watched_seconds: metrics.watchedSeconds,
    required_seconds: metrics.requiredSeconds,
    has_video: metrics.hasVideo,
    video_watched_seconds: metrics.videoWatchedSeconds,
    video_duration_seconds: metrics.videoDurationSeconds,
    video_percent: metrics.videoPercent,
    video_completed: metrics.videoCompleted,
    progress_percent: metrics.progressPercent,
    is_completed: Boolean(a.is_completed || b.is_completed || metrics.isCompleted),
    last_accessed_at: latestTime || new Date().toISOString(),
    completed_at:
      a.completed_at ||
      b.completed_at ||
      (metrics.isCompleted ? new Date().toISOString() : null),
  };
}

export function getLocalProgressRecords() {
  return readLocalRecords();
}

export function notifyCourseProgressUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(COURSE_PROGRESS_EVENT));
  }
}

/**
 * Lưu tiến độ bài giảng của học sinh (lưu ngay vào localStorage + đồng bộ Supabase nền)
 */
export async function saveLessonProgressRecord(payload) {
  if (!payload?.lesson_id || !payload?.student_id) return null;

  const metrics = computeLessonProgressMetrics({
    watchedSeconds: payload.watched_seconds,
    requiredSeconds: payload.required_seconds,
    hasVideo: payload.has_video,
    videoWatchedSeconds: payload.video_watched_seconds,
    videoDurationSeconds: payload.video_duration_seconds,
    videoPercent: payload.video_percent,
    videoCompleted: payload.video_completed,
  });

  const nowIso = new Date().toISOString();
  const nextRecord = {
    student_id: String(payload.student_id),
    student_name: String(payload.student_name || 'Học sinh').trim(),
    student_class: String(payload.student_class || '').trim(),
    student_school: String(payload.student_school || '').trim(),
    course_id: String(payload.course_id || 'standalone'),
    lesson_id: String(payload.lesson_id),
    watched_seconds: metrics.watchedSeconds,
    required_seconds: metrics.requiredSeconds,
    has_video: metrics.hasVideo,
    video_watched_seconds: metrics.videoWatchedSeconds,
    video_duration_seconds: metrics.videoDurationSeconds,
    video_percent: metrics.videoPercent,
    video_completed: metrics.videoCompleted,
    progress_percent: metrics.progressPercent,
    is_completed: metrics.isCompleted,
    last_accessed_at: nowIso,
    completed_at: metrics.isCompleted ? payload.completed_at || nowIso : payload.completed_at || null,
    updated_at: nowIso,
  };

  // 1. Lưu hợp nhất cục bộ tức thì (không giật UI)
  const localList = readLocalRecords();
  const idx = localList.findIndex(
    (r) =>
      String(r.student_id) === nextRecord.student_id &&
      String(r.lesson_id) === nextRecord.lesson_id
  );
  const mergedRecord = idx >= 0 ? mergeTwoRecords(localList[idx], nextRecord) : nextRecord;
  if (idx >= 0) {
    localList[idx] = mergedRecord;
  } else {
    localList.unshift(mergedRecord);
  }
  writeLocalRecords(localList);
  notifyCourseProgressUpdated();

  // 2. Đồng bộ lên Supabase (bỏ qua êm nếu bảng course_lesson_progress chưa chạy SQL)
  try {
    await supabase
      .from('course_lesson_progress')
      .upsert(mergedRecord, { onConflict: 'student_id,lesson_id' });
  } catch {
    // Fallback an toàn trong localStorage
  }

  return mergedRecord;
}

/**
 * Tải bản đồ tiến độ theo lesson_id cho 1 học sinh (gộp Supabase + localStorage)
 */
export async function fetchStudentProgressMap(studentId) {
  const sid = String(studentId || '').trim();
  if (!sid) return {};

  const map = {};
  for (const r of readLocalRecords()) {
    if (String(r.student_id) === sid) {
      map[String(r.lesson_id)] = mergeTwoRecords(map[String(r.lesson_id)], r);
    }
  }

  try {
    const { data, error } = await supabase
      .from('course_lesson_progress')
      .select('*')
      .eq('student_id', sid);

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        const key = String(row.lesson_id);
        map[key] = mergeTwoRecords(map[key], row);
      }
    }
  } catch {
    // Bảng chưa tạo hoặc offline -> dùng dữ liệu local
  }

  return map;
}

/**
 * Tải toàn bộ tiến độ học sinh cho trang Quản lý Giáo viên (gộp Supabase + localStorage)
 */
export async function fetchAllProgressRecordsForTeacher() {
  const mergedByKey = new Map();
  const upsertInMap = (row) => {
    if (!row?.student_id || !row?.lesson_id) return;
    const key = `${String(row.student_id)}::${String(row.lesson_id)}`;
    mergedByKey.set(key, mergeTwoRecords(mergedByKey.get(key), row));
  };

  for (const r of readLocalRecords()) {
    upsertInMap(r);
  }

  let supabaseReady = false;
  try {
    const { data, error } = await supabase
      .from('course_lesson_progress')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(5000);

    if (!error && Array.isArray(data)) {
      supabaseReady = true;
      for (const row of data) {
        upsertInMap(row);
      }
    }
  } catch {
    // fallback local
  }

  return {
    records: Array.from(mergedByKey.values()),
    supabaseReady,
  };
}

/**
 * Tổng hợp tiến độ của 1 Khóa học dựa trên danh sách bài giảng thực tế + bản đồ tiến độ
 */
export function computeCourseProgressSummary(course, courseLessons = [], progressMap = {}) {
  const lessonList = Array.isArray(courseLessons) ? courseLessons : [];

  // Trường hợp khóa học chưa có bài giảng thực tế -> ước tính từ lessonsCount * 20 phút
  if (lessonList.length === 0) {
    const plannedCount = Math.max(0, Number(course?.lessonsCount || 0));
    const totalRequiredSeconds = plannedCount * DEFAULT_LESSON_MINUTES * 60;
    return {
      totalLessons: plannedCount,
      liveLessonsCount: 0,
      completedLessons: 0,
      startedLessons: 0,
      totalWatchedSeconds: 0,
      totalRequiredSeconds,
      remainingSeconds: totalRequiredSeconds,
      percent: 0,
      videoLessonsCount: 0,
      videoCompletedCount: 0,
      videoStartedCount: 0,
      isCourseCompleted: false,
      lastAccessedAt: null,
    };
  }

  let completedLessons = 0;
  let startedLessons = 0;
  let totalWatchedSeconds = 0;
  let totalRequiredSeconds = 0;
  let sumPercent = 0;
  let videoLessonsCount = 0;
  let videoCompletedCount = 0;
  let videoStartedCount = 0;
  let lastAccessedAt = null;

  for (const lesson of lessonList) {
    const reqMin = getLessonRequiredMinutes(lesson);
    const reqSec = reqMin * 60;
    const hasVideo = Boolean(lesson.video_url && String(lesson.video_url).trim());
    if (hasVideo) videoLessonsCount += 1;

    totalRequiredSeconds += reqSec;

    const rec = progressMap[String(lesson.id)];
    if (rec) {
      const metrics = computeLessonProgressMetrics({
        watchedSeconds: rec.watched_seconds,
        requiredSeconds: reqSec,
        hasVideo,
        videoWatchedSeconds: rec.video_watched_seconds,
        videoDurationSeconds: rec.video_duration_seconds,
        videoPercent: rec.video_percent,
        videoCompleted: rec.video_completed,
      });

      const cappedWatched = Math.min(reqSec, metrics.watchedSeconds);
      totalWatchedSeconds += cappedWatched;
      sumPercent += metrics.progressPercent;
      if (metrics.watchedSeconds > 0 || metrics.videoPercent > 0) startedLessons += 1;
      if (metrics.isCompleted || rec.is_completed) completedLessons += 1;
      if (hasVideo && metrics.videoCompleted) videoCompletedCount += 1;
      if (hasVideo && (metrics.videoPercent > 0 || metrics.videoWatchedSeconds > 0)) {
        videoStartedCount += 1;
      }

      if (rec.last_accessed_at) {
        if (!lastAccessedAt || new Date(rec.last_accessed_at) > new Date(lastAccessedAt)) {
          lastAccessedAt = rec.last_accessed_at;
        }
      }
    }
  }

  const percent =
    lessonList.length > 0 ? Math.min(100, Math.round(sumPercent / lessonList.length)) : 0;
  const remainingSeconds = Math.max(0, totalRequiredSeconds - totalWatchedSeconds);
  const isCourseCompleted = lessonList.length > 0 && completedLessons === lessonList.length;

  return {
    totalLessons: lessonList.length,
    liveLessonsCount: lessonList.length,
    completedLessons,
    startedLessons,
    totalWatchedSeconds,
    totalRequiredSeconds,
    remainingSeconds,
    percent: isCourseCompleted ? 100 : percent,
    videoLessonsCount,
    videoCompletedCount,
    videoStartedCount,
    isCourseCompleted,
    lastAccessedAt,
  };
}

/**
 * Chuẩn hóa tên lớp hiển thị khi gom nhóm bảng tiến độ Giáo viên
 */
export function resolveStudentClassLabel(rawClassName) {
  const clean = String(rawClassName || '').trim();
  if (!clean) return 'Chưa gắn lớp';
  return clean;
}

export function isSameClassName(a, b) {
  return canonicalClassKey(a) !== '' && canonicalClassKey(a) === canonicalClassKey(b);
}
