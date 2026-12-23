import { supabase } from '../supabaseClient';
import { getCourses, saveCourses } from '../data/platformStore';
import { createNotificationsBulk } from './notifications';

const LOCAL_REVIEWS_KEY = 'onl_course_reviews_v1';
const LIKED_REVIEWS_KEY = 'onl_liked_course_reviews_v1';

function readLocalReviews() {
  try {
    const raw = localStorage.getItem(LOCAL_REVIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalReviews(list) {
  try {
    localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function readLikedReviewIds() {
  try {
    const raw = localStorage.getItem(LIKED_REVIEWS_KEY);
    return raw ? new Set(JSON.parse(raw).map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveLikedReviewIds(setObj) {
  try {
    localStorage.setItem(LIKED_REVIEWS_KEY, JSON.stringify(Array.from(setObj)));
  } catch {
    // ignore
  }
}

/**
 * Tách các thẻ @tag khỏi nội dung nhận xét (hỗ trợ cả @[Tên Có Dấu] và @TenKhongDau)
 */
export function extractMentionTokens(content, candidateUsers = []) {
  const text = String(content || '');
  const matched = [];
  const seen = new Set();

  // 1. Dạng chuẩn @[Họ Tên]
  const bracketRegex = /@\[([^\]]{1,60})\]/g;
  let m;
  while ((m = bracketRegex.exec(text)) !== null) {
    const name = m[1].trim();
    if (!name) continue;
    const lower = name.toLowerCase();
    const foundUser = candidateUsers.find((u) => (u.name || '').trim().toLowerCase() === lower);
    const key = foundUser?.id ? `id:${foundUser.id}` : `name:${lower}`;
    if (!seen.has(key)) {
      seen.add(key);
      matched.push({
        id: foundUser?.id || null,
        name: foundUser?.name || name,
        role: foundUser?.role || 'student',
      });
    }
  }

  // 2. Dạng @Tên viết trực tiếp (so khớp danh sách người dùng đang có)
  const lowerText = text.toLowerCase();
  for (const u of candidateUsers) {
    const uName = (u?.name || '').trim();
    if (!uName) continue;
    if (lowerText.includes(`@${uName.toLowerCase()}`)) {
      const key = u.id ? `id:${u.id}` : `name:${uName.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        matched.push({
          id: u.id || null,
          name: uName,
          role: u.role || 'student',
        });
      }
    }
  }

  return matched;
}

/**
 * Tách chuỗi văn bản thành các đoạn thường + đoạn @tag nổi bật để hiển thị đẹp
 */
export function tokenizeMentionDisplay(content) {
  const text = String(content || '');
  if (!text) return [];
  const parts = [];
  const regex = /(@\[[^\]]{1,60}\]|@[A-Za-zÀ-ỹ0-9_.-]+(?:\s+[A-ZÀ-Ỹ][a-zà-ỹ]+){0,3})/g;
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    const cleanLabel = raw.startsWith('@[') && raw.endsWith(']') ? `@${raw.slice(2, -1)}` : raw;
    parts.push({ type: 'mention', value: cleanLabel });
    lastIndex = match.index + raw.length;
  }
  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return parts;
}

function mapReviewRow(row, currentUserId, likedSet) {
  const idStr = String(row.id);
  const likedByArr = Array.isArray(row.liked_by) ? row.liked_by.map(String) : [];
  const likedByMe =
    likedSet.has(idStr) || (Boolean(currentUserId) && likedByArr.includes(String(currentUserId)));

  return {
    id: idStr,
    course_id: String(row.course_id),
    parent_id: row.parent_id ? String(row.parent_id) : null,
    user_id: row.user_id ? String(row.user_id) : null,
    author_name: row.author_name || 'Thành viên Onl-Learning',
    author_role: row.author_role || 'student',
    rating: row.parent_id ? 0 : Math.max(1, Math.min(5, Number(row.rating || 5))),
    content: row.content || '',
    tagged_users: Array.isArray(row.tagged_users) ? row.tagged_users : [],
    likes: Math.max(0, Number(row.likes || 0)),
    liked_by: likedByArr,
    likedByMe,
    created_at: row.created_at || new Date().toISOString(),
    source: row.source || 'supabase',
  };
}

export async function fetchCourseReviews(courseId, currentUserId = '') {
  const cid = String(courseId || '');
  const likedSet = readLikedReviewIds();
  const localMatches = readLocalReviews()
    .filter((r) => String(r.course_id) === cid)
    .map((r) => mapReviewRow({ ...r, source: 'local' }, currentUserId, likedSet));

  try {
    const { data, error } = await supabase
      .from('course_reviews')
      .select('*')
      .eq('course_id', cid)
      .order('created_at', { ascending: false });

    if (error) {
      return { reviews: localMatches, supabaseReady: false };
    }

    const dbMapped = (data || []).map((r) =>
      mapReviewRow({ ...r, source: 'supabase' }, currentUserId, likedSet)
    );
    const seen = new Set(dbMapped.map((r) => r.id));
    const merged = [...dbMapped, ...localMatches.filter((r) => !seen.has(r.id))];
    return { reviews: merged, supabaseReady: true };
  } catch {
    return { reviews: localMatches, supabaseReady: false };
  }
}

export async function fetchMentionCandidatesForCourse(course, existingReviews = []) {
  const map = new Map();
  const addCandidate = (id, name, role = 'student') => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return;
    const key = cleanName.toLowerCase();
    if (!map.has(key) || (id && !map.get(key).id)) {
      map.set(key, {
        id: id ? String(id) : map.get(key)?.id || null,
        name: cleanName,
        role,
      });
    }
  };

  if (course?.teacherName) {
    addCandidate(course.teacherId, course.teacherName, 'teacher');
  }
  for (const r of existingReviews) {
    addCandidate(r.user_id, r.author_name, r.author_role);
  }

  try {
    const { data, error } = await supabase
      .from('users')
      .select('id, full_name, role')
      .order('created_at', { ascending: false })
      .limit(120);

    if (!error && Array.isArray(data)) {
      for (const u of data) {
        addCandidate(u.id, u.full_name, u.role || 'student');
      }
    }
  } catch {
    // ignore offline
  }

  return Array.from(map.values());
}

/**
 * Đồng bộ lại điểm sao trung bình vào bảng courses (hoặc localStorage) khi có đánh giá mới
 */
async function syncCourseAverageRating(course, topLevelReviews) {
  if (!course || !Array.isArray(topLevelReviews) || topLevelReviews.length === 0) return null;
  const total = topLevelReviews.reduce((acc, r) => acc + Number(r.rating || 5), 0);
  const newCount = topLevelReviews.length;
  const newRating = Number((total / newCount).toFixed(1));

  try {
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
  } catch {
    // ignore
  }
  return { rating: newRating, ratingCount: newCount };
}

export async function createCourseReviewOrReply({
  course,
  parentReview = null,
  authUser,
  rating = 5,
  content,
  mentionCandidates = [],
  existingReviews = [],
}) {
  const cleanContent = String(content || '').trim();
  if (!cleanContent) throw new Error('Vui lòng nhập nội dung nhận xét hoặc bình luận!');

  const taggedUsers = extractMentionTokens(cleanContent, mentionCandidates);
  const rowPayload = {
    course_id: String(course.id),
    parent_id: parentReview ? String(parentReview.id) : null,
    user_id: authUser?.id ? String(authUser.id) : null,
    author_name: authUser?.name || 'Thành viên Onl-Learning',
    author_role: authUser?.role || 'student',
    rating: parentReview ? 0 : Math.max(1, Math.min(5, Number(rating || 5))),
    content: cleanContent,
    tagged_users: taggedUsers,
    likes: 0,
    liked_by: [],
  };

  let created = null;
  let savedToSupabase = false;

  try {
    const { data, error } = await supabase
      .from('course_reviews')
      .insert([rowPayload])
      .select()
      .single();

    if (!error && data) {
      created = mapReviewRow({ ...data, source: 'supabase' }, authUser?.id, readLikedReviewIds());
      savedToSupabase = true;
    }
  } catch {
    // Fallback localStorage bên dưới
  }

  if (!created) {
    const localObj = {
      ...rowPayload,
      id: `crev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      created_at: new Date().toISOString(),
      source: 'local',
    };
    const nextLocal = [localObj, ...readLocalReviews()];
    writeLocalReviews(nextLocal);
    created = mapReviewRow(localObj, authUser?.id, readLikedReviewIds());
  }

  // Tính lại điểm trung bình khóa học nếu là đánh giá gốc (có chấm sao)
  let updatedRatingMeta = null;
  if (!parentReview) {
    const topLevels = [created, ...existingReviews.filter((r) => !r.parent_id)];
    updatedRatingMeta = await syncCourseAverageRating(course, topLevels);
  }

  // Gửi thông báo cho người được @tag, tác giả nhận xét gốc (nếu là phản hồi) và giảng viên phụ trách
  const notifications = [];
  const reviewLink = `/courses/${course.id}#course-reviews`;
  const actorName = rowPayload.author_name;

  for (const tagged of taggedUsers) {
    if (tagged.id) {
      notifications.push({
        recipientId: tagged.id,
        type: 'course_mention',
        title: `${actorName} đã nhắc đến bạn trong khóa "${course.title}"`,
        message: cleanContent.slice(0, 140),
        link: reviewLink,
        actorName,
      });
    }
  }

  if (parentReview?.user_id) {
    notifications.push({
      recipientId: parentReview.user_id,
      type: 'course_reply',
      title: `${actorName} đã trả lời nhận xét của bạn`,
      message: cleanContent.slice(0, 140),
      link: reviewLink,
      actorName,
    });
  } else if (course?.teacherId && !String(course.teacherId).startsWith('gv-')) {
    notifications.push({
      recipientId: course.teacherId,
      type: 'course_review',
      title: `Đánh giá ${rowPayload.rating}⭐ mới cho khóa "${course.title}"`,
      message: `${actorName}: ${cleanContent.slice(0, 120)}`,
      link: reviewLink,
      actorName,
    });
  }

  if (notifications.length > 0) {
    createNotificationsBulk(notifications);
  }

  return { review: created, savedToSupabase, updatedRatingMeta };
}

export async function toggleCourseReviewLike(review, currentUserId = '') {
  const likedSet = readLikedReviewIds();
  const idStr = String(review.id);
  const actorKey = currentUserId ? String(currentUserId) : 'anon_local';
  const alreadyLiked = Boolean(review.likedByMe);

  const nextLiked = !alreadyLiked;
  const nextLikes = Math.max(0, Number(review.likes || 0) + (nextLiked ? 1 : -1));
  const curArr = Array.isArray(review.liked_by) ? review.liked_by.map(String) : [];
  const nextLikedBy = nextLiked
    ? Array.from(new Set([...curArr, actorKey]))
    : curArr.filter((x) => x !== actorKey);

  if (nextLiked) likedSet.add(idStr);
  else likedSet.delete(idStr);
  saveLikedReviewIds(likedSet);

  if (review.source === 'supabase') {
    try {
      await supabase
        .from('course_reviews')
        .update({ likes: nextLikes, liked_by: nextLikedBy })
        .eq('id', review.id);
    } catch {
      // ignore
    }
  } else {
    const updated = readLocalReviews().map((r) =>
      String(r.id) === idStr ? { ...r, likes: nextLikes, liked_by: nextLikedBy } : r
    );
    writeLocalReviews(updated);
  }

  return {
    ...review,
    likes: nextLikes,
    liked_by: nextLikedBy,
    likedByMe: nextLiked,
  };
}

export async function deleteCourseReviewItem(review) {
  const idStr = String(review.id);
  if (review.source === 'supabase') {
    try {
      await supabase.from('course_reviews').delete().eq('parent_id', idStr);
      await supabase.from('course_reviews').delete().eq('id', review.id);
    } catch {
      // ignore
    }
  }
  const localList = readLocalReviews();
  if (localList.some((r) => String(r.id) === idStr || String(r.parent_id || '') === idStr)) {
    writeLocalReviews(
      localList.filter((r) => String(r.id) !== idStr && String(r.parent_id || '') !== idStr)
    );
  }
}
