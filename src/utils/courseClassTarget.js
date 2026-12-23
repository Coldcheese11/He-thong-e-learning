import { supabase } from '../supabaseClient';
import { getClassGradeId, isClassArchived, normalizeGradeId } from './gradeHierarchy';

const COURSE_TARGET_CLASSES_KEY = 'onl_course_target_classes_v1';
const LESSON_TARGET_CLASSES_KEY = 'onl_lesson_target_classes_v1';
const LESSON_REQUIRED_MIN_KEY = 'onl_lesson_required_min_v1';

export const DEFAULT_LESSON_MINUTES = 20;

export const STANDARD_CLASSES_BY_GRADE = {
  '10': Array.from({ length: 10 }, (_, i) => `10A${i + 1}`),
  '11': Array.from({ length: 10 }, (_, i) => `11A${i + 1}`),
  '12': Array.from({ length: 10 }, (_, i) => `12A${i + 1}`),
  other: [],
};

function readMap(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeMap(key, map) {
  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Chuẩn hóa khóa so khớp tên lớp (VD: "Lớp 12a1", "12A1", " 12a 1 " -> "12A1")
 */
export function canonicalClassKey(raw) {
  return String(raw || '')
    .trim()
    .replace(/^(?:lớp|lop)\s+/i, '')
    .replace(/\s+/g, '')
    .toUpperCase();
}

/**
 * Chuẩn hóa mảng tên lớp (lọc trống, bỏ trùng theo canonicalClassKey)
 */
export function normalizeTargetClassesList(rawList) {
  const arr = Array.isArray(rawList)
    ? rawList
    : typeof rawList === 'string'
    ? rawList.split(/[,\n;]+/)
    : [];

  const seen = new Set();
  const result = [];
  for (const item of arr) {
    const clean = String(item || '').trim().replace(/\s+/g, ' ');
    if (!clean) continue;
    const key = canonicalClassKey(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

export function getCourseTargetClasses(courseObj) {
  if (!courseObj) return [];
  if (Array.isArray(courseObj.target_classes) && courseObj.target_classes.length > 0) {
    return normalizeTargetClassesList(courseObj.target_classes);
  }
  if (Array.isArray(courseObj.targetClasses) && courseObj.targetClasses.length > 0) {
    return normalizeTargetClassesList(courseObj.targetClasses);
  }
  if (courseObj.id !== undefined && courseObj.id !== null) {
    const map = readMap(COURSE_TARGET_CLASSES_KEY);
    const saved = map[String(courseObj.id)];
    if (Array.isArray(saved)) return normalizeTargetClassesList(saved);
  }
  return [];
}

export function setCourseTargetClassesLocal(courseId, classList) {
  if (courseId === undefined || courseId === null || courseId === '') return;
  const clean = normalizeTargetClassesList(classList);
  const map = readMap(COURSE_TARGET_CLASSES_KEY);
  if (clean.length > 0) {
    map[String(courseId)] = clean;
  } else {
    delete map[String(courseId)];
  }
  writeMap(COURSE_TARGET_CLASSES_KEY, map);
}

export function getLessonTargetClasses(lessonObj) {
  if (!lessonObj) return [];
  if (Array.isArray(lessonObj.target_classes) && lessonObj.target_classes.length > 0) {
    return normalizeTargetClassesList(lessonObj.target_classes);
  }
  if (Array.isArray(lessonObj.targetClasses) && lessonObj.targetClasses.length > 0) {
    return normalizeTargetClassesList(lessonObj.targetClasses);
  }
  if (lessonObj.id !== undefined && lessonObj.id !== null) {
    const map = readMap(LESSON_TARGET_CLASSES_KEY);
    const saved = map[String(lessonObj.id)];
    if (Array.isArray(saved)) return normalizeTargetClassesList(saved);
  }
  return [];
}

export function setLessonTargetClassesLocal(lessonId, classList) {
  if (lessonId === undefined || lessonId === null || lessonId === '') return;
  const clean = normalizeTargetClassesList(classList);
  const map = readMap(LESSON_TARGET_CLASSES_KEY);
  if (clean.length > 0) {
    map[String(lessonId)] = clean;
  } else {
    delete map[String(lessonId)];
  }
  writeMap(LESSON_TARGET_CLASSES_KEY, map);
}

export function parseMinutesFromDuration(durationText, fallback = DEFAULT_LESSON_MINUTES) {
  const str = String(durationText || '').trim().toLowerCase();
  if (!str) return fallback;
  const hrMatch = str.match(/(\d+(?:[.,]\d+)?)\s*(?:giờ|gio|h\b)/);
  const minMatch = str.match(/(\d+(?:[.,]\d+)?)\s*(?:phút|phut|p\b|m\b)/);
  let total = 0;
  if (hrMatch) total += Math.round(Number(hrMatch[1].replace(',', '.')) * 60);
  if (minMatch) total += Math.round(Number(minMatch[1].replace(',', '.')));
  if (total > 0) return total;
  const plainNum = str.match(/^(\d+)$/);
  if (plainNum) return Math.max(1, Number(plainNum[1]));
  return fallback;
}

export function getLessonRequiredMinutes(lessonObj) {
  if (!lessonObj) return DEFAULT_LESSON_MINUTES;
  const direct = Number(lessonObj.required_minutes ?? lessonObj.requiredMinutes);
  if (Number.isFinite(direct) && direct > 0) return Math.round(direct);
  if (lessonObj.id !== undefined && lessonObj.id !== null) {
    const map = readMap(LESSON_REQUIRED_MIN_KEY);
    const saved = Number(map[String(lessonObj.id)]);
    if (Number.isFinite(saved) && saved > 0) return Math.round(saved);
  }
  // Nếu bài cũ ghi "45 phút" mà chưa cài required_minutes riêng, giữ tối đa theo duration hoặc mặc định 20 phút
  if (lessonObj.duration) {
    return parseMinutesFromDuration(lessonObj.duration, DEFAULT_LESSON_MINUTES);
  }
  return DEFAULT_LESSON_MINUTES;
}

export function setLessonRequiredMinutesLocal(lessonId, minutes) {
  if (lessonId === undefined || lessonId === null || lessonId === '') return;
  const num = Math.max(1, Math.round(Number(minutes) || DEFAULT_LESSON_MINUTES));
  const map = readMap(LESSON_REQUIRED_MIN_KEY);
  map[String(lessonId)] = num;
  writeMap(LESSON_REQUIRED_MIN_KEY, map);
}

/**
 * Kiểm tra xem 1 khóa học (hoặc bài giảng) có khớp với danh sách lớp của học sinh không
 */
export function matchTargetScope(gradeText, targetClasses = [], selectedClassNames = []) {
  const cleanTargets = normalizeTargetClassesList(targetClasses);
  const cleanSelected = normalizeTargetClassesList(selectedClassNames);
  if (cleanSelected.length === 0) {
    return { matched: true, scope: cleanTargets.length > 0 ? 'exact_class' : 'whole_grade', matchedClasses: [] };
  }

  const selectedKeys = new Set(cleanSelected.map(canonicalClassKey));

  // Nếu khóa học / bài giảng chỉ định rõ danh sách lớp -> kiểm tra khớp chính xác tên lớp
  if (cleanTargets.length > 0) {
    const matchedClasses = cleanTargets.filter((cls) => selectedKeys.has(canonicalClassKey(cls)));
    return {
      matched: matchedClasses.length > 0,
      scope: matchedClasses.length > 0 ? 'exact_class' : 'other_class',
      matchedClasses,
    };
  }

  // Nếu targetClasses rỗng -> áp dụng cho TOÀN KHỐI của khóa học đó
  const courseGradeId = normalizeGradeId(gradeText);
  if (courseGradeId === 'other' || !gradeText || String(gradeText).toLowerCase().includes('tất cả')) {
    return { matched: true, scope: 'whole_grade', matchedClasses: [] };
  }

  const studentGrades = new Set(cleanSelected.map((cls) => normalizeGradeId(cls)));
  const matchedGrade = studentGrades.has(courseGradeId);
  return {
    matched: matchedGrade,
    scope: matchedGrade ? 'whole_grade' : 'other_grade',
    matchedClasses: [],
  };
}

/**
 * Hiển thị nhãn ngắn gọn đối tượng lớp / khối trên thẻ khóa học & bài giảng
 */
export function formatTargetScopeLabel(gradeText, targetClasses = []) {
  const clean = normalizeTargetClassesList(targetClasses);
  if (clean.length === 0) {
    const g = String(gradeText || '').trim();
    if (!g || g.toLowerCase().includes('tất cả')) return 'Tất cả các khối';
    return g.toLowerCase().startsWith('toàn') ? g : `Toàn ${g}`;
  }
  if (clean.length <= 3) return `Lớp ${clean.join(', ')}`;
  return `Lớp ${clean.slice(0, 3).join(', ')} (+${clean.length - 3})`;
}

/**
 * Lấy danh sách toàn bộ lớp đã tạo từ bảng `classes` (không bao gồm lớp đã lưu trữ cuối năm)
 */
export async function fetchCreatedClassesList() {
  try {
    const { data, error } = await supabase
      .from('classes')
      .select('id, name, invite_code, teacher_id, created_at')
      .order('created_at', { ascending: false });

    if (error || !Array.isArray(data)) return [];
    return data
      .filter((c) => c?.name && !isClassArchived(c))
      .map((c) => ({
        ...c,
        gradeId: getClassGradeId(c),
      }));
  } catch {
    return [];
  }
}

/**
 * Lấy danh sách tên lớp mà học sinh đang tham gia (từ bảng `class_members` + bộ nhớ tạm nếu khách)
 */
export async function fetchStudentClassNames(studentId) {
  const names = [];
  const savedClass =
    localStorage.getItem('user_class') || localStorage.getItem('guest_student_class') || '';
  if (savedClass.trim()) names.push(savedClass.trim());

  if (studentId) {
    try {
      const { data, error } = await supabase
        .from('class_members')
        .select('class_id, classes(id, name)')
        .eq('student_id', studentId);

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (row?.classes?.name) {
            names.push(row.classes.name);
          }
        }
      }
    } catch {
      // ignore if guest / non-uuid
    }
  }

  return normalizeTargetClassesList(names);
}
