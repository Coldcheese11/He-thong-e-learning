import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Star,
  Heart,
  MessageSquare,
  Send,
  AtSign,
  Trash2,
  LogIn,
  Sparkles,
  CornerDownRight,
} from 'lucide-react';
import { getStoredAuthUser } from '../utils/authSecurity';
import { formatRelativeTime } from '../utils/notifications';
import {
  createCourseReviewOrReply,
  deleteCourseReviewItem,
  fetchCourseReviews,
  fetchMentionCandidatesForCourse,
  toggleCourseReviewLike,
  tokenizeMentionDisplay,
} from '../utils/courseReviewsSync';

const STAR_LABELS = {
  5: 'Xuất sắc — Rất hài lòng',
  4: 'Tốt — Dễ hiểu, chất lượng',
  3: 'Ổn — Khá hữu ích',
  2: 'Cần cải thiện thêm',
  1: 'Chưa phù hợp',
};

function getRoleBadge(role) {
  if (role === 'super_admin') {
    return { label: 'Quản trị viên', cls: 'bg-amber-100 text-amber-800 border border-amber-200' };
  }
  if (role === 'teacher') {
    return { label: 'Giáo viên', cls: 'bg-[#255456] text-[#7FFFD4]' };
  }
  return { label: 'Học sinh', cls: 'bg-[#AFEEEE]/55 text-[#007575]' };
}

/**
 * Ô nhập nội dung hỗ trợ gợi ý @Tag người dùng tự động khi gõ ký tự '@'
 */
function MentionInputBox({
  value,
  onChange,
  candidates = [],
  placeholder = 'Viết nhận xét của bạn... (gõ @ để tag tên giáo viên hoặc bạn học)',
  rows = 3,
  disabled = false,
  inputRef = null,
}) {
  const localRef = useRef(null);
  const activeRef = inputRef || localRef;
  const [mentionQuery, setMentionQuery] = useState(null); // null -> đóng popup; string -> đang gõ sau '@'
  const [mentionStartPos, setMentionStartPos] = useState(-1);

  const filteredCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    return candidates
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, 7);
  }, [candidates, mentionQuery]);

  const handleTextChange = (e) => {
    const nextVal = e.target.value;
    const cursorPos = e.target.selectionStart ?? nextVal.length;
    onChange(nextVal);

    const beforeCursor = nextVal.slice(0, cursorPos);
    const match = beforeCursor.match(/(?:^|\s)@([^\s@[\]]{0,30})$/);
    if (match) {
      setMentionQuery(match[1]);
      setMentionStartPos(cursorPos - match[1].length - 1);
    } else {
      setMentionQuery(null);
      setMentionStartPos(-1);
    }
  };

  const insertCandidate = (candidate) => {
    const start = mentionStartPos >= 0 ? mentionStartPos : value.length;
    const cursorPos = activeRef.current?.selectionStart ?? value.length;
    const prefix = value.slice(0, start);
    const suffix = value.slice(Math.max(start, cursorPos));
    const token = `@[${candidate.name}] `;
    const nextText = `${prefix}${token}${suffix}`;
    onChange(nextText);
    setMentionQuery(null);
    setMentionStartPos(-1);

    requestAnimationFrame(() => {
      if (activeRef.current) {
        const pos = prefix.length + token.length;
        activeRef.current.focus();
        activeRef.current.setSelectionRange(pos, pos);
      }
    });
  };

  const triggerAtButton = () => {
    const prefix = value && !value.endsWith(' ') ? `${value} @` : `${value}@`;
    onChange(prefix);
    setMentionStartPos(prefix.length - 1);
    setMentionQuery('');
    requestAnimationFrame(() => {
      if (activeRef.current) {
        activeRef.current.focus();
        activeRef.current.setSelectionRange(prefix.length, prefix.length);
      }
    });
  };

  return (
    <div className="relative space-y-1.5">
      <textarea
        ref={activeRef}
        rows={rows}
        disabled={disabled}
        value={value}
        onChange={handleTextChange}
        placeholder={placeholder}
        className="w-full px-3.5 py-2.5 bg-white border border-[#5F9EA0]/45 rounded-xl text-sm text-[#255456] focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none resize-none"
      />

      <div className="flex items-center justify-between text-[11px] text-[#5F9EA0]">
        <button
          type="button"
          onClick={triggerAtButton}
          disabled={disabled}
          className="inline-flex items-center gap-1 font-bold text-[#008B8B] hover:text-[#006D5B] px-2 py-0.5 rounded-lg hover:bg-[#AFEEEE]/40 transition-colors"
        >
          <AtSign size={12} /> Tag tên người dùng
        </button>
        <span>Gõ @ để nhắc tên giáo viên hoặc bạn học</span>
      </div>

      {mentionQuery !== null && filteredCandidates.length > 0 && (
        <div className="ios-modal-pop absolute left-0 bottom-full mb-1.5 w-72 max-w-full bg-white rounded-2xl border border-[#48D1CC] shadow-xl z-30 overflow-hidden">
          <div className="bg-[#F4FAFA] px-3 py-1.5 text-[10px] font-black uppercase text-[#007575] border-b border-[#AFEEEE]/60">
            Chọn người để @tag
          </div>
          <div className="max-h-52 overflow-y-auto divide-y divide-gray-100">
            {filteredCandidates.map((cand, idx) => {
              const badge = getRoleBadge(cand.role);
              return (
                <button
                  key={`${cand.id || cand.name}-${idx}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertCandidate(cand);
                  }}
                  className="w-full px-3 py-2 text-left hover:bg-[#E8F8F8] flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="font-bold text-xs text-[#255456] truncate">{cand.name}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${badge.cls}`}>
                    {badge.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function FormattedCommentText({ text }) {
  const tokens = tokenizeMentionDisplay(text);
  return (
    <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-line break-words">
      {tokens.map((tok, idx) =>
        tok.type === 'mention' ? (
          <span
            key={idx}
            className="inline-block bg-[#AFEEEE]/55 text-[#006D5B] font-extrabold px-1.5 py-0.2 rounded-md mx-0.5"
          >
            {tok.value}
          </span>
        ) : (
          <React.Fragment key={idx}>{tok.value}</React.Fragment>
        )
      )}
    </p>
  );
}

export default function CourseReviewsSection({
  course,
  presetStar = 0,
  onCourseRatingUpdated = null,
}) {
  const [authUser, setAuthUser] = useState(() => getStoredAuthUser());
  const [reviews, setReviews] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);

  const [rating, setRating] = useState(5);
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [filterStar, setFilterStar] = useState('all'); // 'all' | '5' | '4' | 'low'
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'likes'

  const [replyTargetId, setReplyTargetId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);

  const reviewTextareaRef = useRef(null);

  useEffect(() => {
    if (presetStar >= 1 && presetStar <= 5) {
      setRating(presetStar);
      if (reviewTextareaRef.current) {
        reviewTextareaRef.current.focus();
      }
    }
  }, [presetStar]);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      if (!course?.id) return;
      setLoading(true);
      const user = getStoredAuthUser();
      setAuthUser(user);
      const res = await fetchCourseReviews(course.id, user?.id || '');
      const cands = await fetchMentionCandidatesForCourse(course, res.reviews || []);
      if (!active) return;
      setReviews(res.reviews || []);
      setCandidates(cands || []);
      setLoading(false);
    };

    loadAll();
    const onAuth = () => setAuthUser(getStoredAuthUser());
    window.addEventListener('onl-auth-updated', onAuth);
    window.addEventListener('storage', onAuth);
    return () => {
      active = false;
      window.removeEventListener('onl-auth-updated', onAuth);
      window.removeEventListener('storage', onAuth);
    };
  }, [course]);

  const topLevelReviews = useMemo(() => reviews.filter((r) => !r.parent_id), [reviews]);

  const repliesByParentId = useMemo(() => {
    const map = {};
    for (const r of reviews) {
      if (!r.parent_id) continue;
      const pid = String(r.parent_id);
      if (!map[pid]) map[pid] = [];
      map[pid].push(r);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    }
    return map;
  }, [reviews]);

  // Thống kê sao
  const ratingStats = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of topLevelReviews) {
      const s = Math.max(1, Math.min(5, Math.round(Number(r.rating || 5))));
      counts[s] += 1;
    }
    const total = topLevelReviews.length;
    const avg =
      total > 0
        ? (
            topLevelReviews.reduce((acc, r) => acc + Number(r.rating || 5), 0) / total
          ).toFixed(1)
        : Number(course?.rating || 5).toFixed(1);
    return { counts, total, avg };
  }, [topLevelReviews, course?.rating]);

  const visibleReviews = useMemo(() => {
    let list = [...topLevelReviews];
    if (filterStar === '5') list = list.filter((r) => r.rating === 5);
    else if (filterStar === '4') list = list.filter((r) => r.rating === 4);
    else if (filterStar === 'low') list = list.filter((r) => r.rating <= 3);

    if (sortBy === 'likes') {
      list.sort((a, b) => b.likes - a.likes || new Date(b.created_at) - new Date(a.created_at));
    } else {
      list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    return list;
  }, [topLevelReviews, filterStar, sortBy]);

  const canDelete = (item) => {
    if (!authUser) return false;
    if (authUser.role === 'super_admin' || authUser.role === 'teacher') return true;
    return item.user_id && String(item.user_id) === String(authUser.id);
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!authUser) {
      alert('Vui lòng đăng nhập tài khoản để viết đánh giá & nhận xét khóa học!');
      return;
    }
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      const res = await createCourseReviewOrReply({
        course,
        parentReview: null,
        authUser,
        rating,
        content,
        mentionCandidates: candidates,
        existingReviews: reviews,
      });
      setReviews((prev) => [res.review, ...prev]);
      setContent('');
      setRating(5);
      if (res.updatedRatingMeta && typeof onCourseRatingUpdated === 'function') {
        onCourseRatingUpdated(res.updatedRatingMeta);
      }
    } catch (err) {
      alert(err.message || 'Không thể gửi đánh giá lúc này.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenReply = (parentReview, mentionAuthorName) => {
    if (!authUser) {
      alert('Vui lòng đăng nhập tài khoản để trả lời và @tag nhận xét!');
      return;
    }
    setReplyTargetId(parentReview.id);
    const nameToTag = mentionAuthorName || parentReview.author_name;
    setReplyText(nameToTag ? `@[${nameToTag}] ` : '');
  };

  const handleSubmitReply = async (e, parentReview) => {
    e.preventDefault();
    if (!authUser || !replyText.trim()) return;
    setSubmittingReply(true);
    try {
      const res = await createCourseReviewOrReply({
        course,
        parentReview,
        authUser,
        rating: 0,
        content: replyText,
        mentionCandidates: candidates,
        existingReviews: reviews,
      });
      setReviews((prev) => [...prev, res.review]);
      setReplyText('');
      setReplyTargetId(null);
    } catch (err) {
      alert(err.message || 'Không thể gửi phản hồi lúc này.');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleToggleLike = async (item) => {
    const updated = await toggleCourseReviewLike(item, authUser?.id || '');
    setReviews((prev) => prev.map((r) => (r.id === item.id ? updated : r)));
  };

  const handleDelete = async (item) => {
    if (!window.confirm('Bạn có chắc muốn xóa nhận xét / bình luận này?')) return;
    await deleteCourseReviewItem(item);
    setReviews((prev) =>
      prev.filter((r) => r.id !== item.id && String(r.parent_id || '') !== item.id)
    );
  };

  return (
    <section
      id="course-reviews"
      className="bg-white rounded-3xl border border-[#AFEEEE] shadow-sm p-6 md:p-8 space-y-6 scroll-mt-24"
    >
      {/* TIÊU ĐỀ & TỔNG QUAN ĐIỂM SAO */}
      <div className="flex flex-col md:flex-row gap-6 md:items-center justify-between pb-6 border-b border-[#AFEEEE]/70">
        <div className="space-y-1.5">
          <h2 className="text-xl md:text-2xl font-black text-[#255456] flex items-center gap-2">
            <MessageSquare size={22} className="text-[#008B8B]" /> Đánh Giá &amp; Thảo Luận Khóa Học
          </h2>
          <p className="text-xs sm:text-sm text-gray-500">
            Chia sẻ cảm nhận về khóa học, bấm <strong>@Tag</strong> để nhắc tên giáo viên hoặc bạn học và thả tim ❤️ cho nhận xét hữu ích.
          </p>
        </div>

        <div className="flex items-center gap-5 bg-[#F4FAFA] border border-[#AFEEEE] rounded-2xl p-4 shrink-0">
          <div className="text-center pr-4 border-r border-[#AFEEEE]/80">
            <div className="text-3xl font-black text-[#008B8B]">{ratingStats.avg}</div>
            <div className="flex items-center justify-center gap-0.5 my-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  size={13}
                  className={
                    s <= Math.round(Number(ratingStats.avg))
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-gray-200'
                  }
                />
              ))}
            </div>
            <div className="text-[11px] font-bold text-[#5F9EA0]">
              {ratingStats.total} nhận xét
            </div>
          </div>

          <div className="space-y-1 min-w-[140px]">
            {[5, 4, 3, 2, 1].map((star) => {
              const cnt = ratingStats.counts[star] || 0;
              const pct = ratingStats.total > 0 ? Math.round((cnt / ratingStats.total) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-2 text-[11px]">
                  <span className="font-bold text-[#255456] w-7">{star}★</span>
                  <div className="flex-1 h-1.5 rounded-full bg-white overflow-hidden border border-[#AFEEEE]/60">
                    <div
                      className="h-full bg-amber-400 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-gray-400 w-5 text-right">{cnt}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* FORM VIẾT ĐÁNH GIÁ & NHẬN XÉT */}
      {authUser ? (
        <form
          onSubmit={handleSubmitReview}
          className="bg-[#F4FAFA] rounded-2xl border border-[#AFEEEE] p-4 md:p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#008B8B] to-[#20B2AA] text-white font-black text-xs flex items-center justify-center">
                {(authUser.name || 'U').charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="text-xs font-black text-[#255456]">{authUser.name}</div>
                <div className="text-[10px] font-bold text-[#5F9EA0]">
                  Đánh giá công khai cho khóa học này
                </div>
              </div>
            </div>

            {/* Chọn số sao 1-5 */}
            <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-xl border border-[#AFEEEE]">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setRating(s)}
                  className="p-0.5 hover:scale-125 transition-transform"
                  title={`${s} sao`}
                >
                  <Star
                    size={20}
                    className={
                      s <= rating ? 'text-amber-400 fill-amber-400' : 'text-gray-300'
                    }
                  />
                </button>
              ))}
              <span className="text-xs font-bold text-[#007575] ml-1 hidden sm:inline">
                {STAR_LABELS[rating]}
              </span>
            </div>
          </div>

          <MentionInputBox
            inputRef={reviewTextareaRef}
            value={content}
            onChange={setContent}
            candidates={candidates}
            placeholder="Viết nhận xét chi tiết về bài giảng, thầy/cô hoặc gõ @ để tag ai đó..."
            rows={3}
            disabled={submitting}
          />

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting || !content.trim()}
              className="ios-tap inline-flex items-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-5 py-2.5 rounded-xl text-sm font-black shadow-sm disabled:opacity-50 transition-colors"
            >
              <Send size={15} /> {submitting ? 'Đang gửi...' : 'Gửi đánh giá & nhận xét'}
            </button>
          </div>
        </form>
      ) : (
        <div className="bg-[#F4FAFA] rounded-2xl border border-dashed border-[#48D1CC] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-[#255456]">
            <strong>Đăng nhập tài khoản</strong> để viết đánh giá 1–5 sao, thả tim ❤️ và <strong>@tag</strong> trao đổi cùng giáo viên &amp; bạn học.
          </div>
          <Link
            to="/auth"
            className="inline-flex items-center justify-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-4 py-2.5 rounded-xl text-xs font-black shrink-0"
          >
            <LogIn size={15} /> Đăng nhập ngay
          </Link>
        </div>
      )}

      {/* BỘ LỌC & SẮP XẾP NHẬN XÉT */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: `Tất cả (${ratingStats.total})` },
            { id: '5', label: `5 sao (${ratingStats.counts[5]})` },
            { id: '4', label: `4 sao (${ratingStats.counts[4]})` },
            {
              id: 'low',
              label: `≤ 3 sao (${ratingStats.counts[3] + ratingStats.counts[2] + ratingStats.counts[1]})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterStar(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                filterStar === tab.id
                  ? 'bg-[#008B8B] text-white border-[#008B8B]'
                  : 'bg-white text-[#367588] border-[#AFEEEE] hover:bg-[#F4FAFA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-1.5 rounded-xl border border-[#AFEEEE] bg-[#F4FAFA] text-xs font-bold text-[#255456] outline-none focus:border-[#008B8B]"
        >
          <option value="newest">Sắp xếp: Mới nhất</option>
          <option value="likes">Sắp xếp: Nhiều lượt thích nhất</option>
        </select>
      </div>

      {/* DANH SÁCH NHẬN XÉT & BÌNH LUẬN PHẢN HỒI */}
      {loading ? (
        <div className="py-8 text-center text-sm font-bold text-[#008B8B]">
          Đang tải đánh giá khóa học...
        </div>
      ) : visibleReviews.length === 0 ? (
        <div className="py-10 text-center bg-[#FAFDFD] rounded-2xl border border-dashed border-[#AFEEEE] space-y-1.5">
          <Sparkles size={28} className="mx-auto text-[#5F9EA0]" />
          <p className="font-bold text-sm text-[#255456]">
            Chưa có nhận xét nào ở mục này.
          </p>
          <p className="text-xs text-gray-500">
            Hãy là người đầu tiên đánh giá để giúp bạn học khác hiểu rõ hơn về khóa học!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleReviews.map((rev) => {
            const roleMeta = getRoleBadge(rev.author_role);
            const replies = repliesByParentId[rev.id] || [];
            const isReplyingHere = replyTargetId === rev.id;

            return (
              <div
                key={rev.id}
                className="rounded-2xl border border-[#AFEEEE]/85 bg-[#FAFDFD] p-4 md:p-5 space-y-3"
              >
                {/* Header nhận xét */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#255456] to-[#008B8B] text-white font-black text-sm flex items-center justify-center shrink-0">
                      {(rev.author_name || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-black text-sm text-[#255456] truncate">
                          {rev.author_name}
                        </span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${roleMeta.cls}`}>
                          {roleMeta.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              size={12}
                              className={
                                s <= rev.rating
                                  ? 'text-amber-400 fill-amber-400'
                                  : 'text-gray-200'
                              }
                            />
                          ))}
                        </div>
                        <span className="text-[11px] text-gray-400">
                          • {formatRelativeTime(rev.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {canDelete(rev) && (
                    <button
                      type="button"
                      onClick={() => handleDelete(rev)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                      title="Xóa nhận xét"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                {/* Nội dung nhận xét có tô sáng @Tag */}
                <FormattedCommentText text={rev.content} />

                {/* Thanh hành động: Thích + Trả lời / Tag */}
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleToggleLike(rev)}
                    className={`ios-tap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      rev.likedByMe
                        ? 'bg-rose-50 text-rose-600 border-rose-200 shadow-2xs'
                        : 'bg-white text-[#367588] border-[#AFEEEE] hover:border-rose-200 hover:text-rose-500'
                    }`}
                  >
                    <Heart size={13} className={rev.likedByMe ? 'fill-rose-500 text-rose-500' : ''} />
                    <span>Thích</span>
                    {rev.likes > 0 && <span className="font-black">({rev.likes})</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      isReplyingHere ? setReplyTargetId(null) : handleOpenReply(rev, rev.author_name)
                    }
                    className="ios-tap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white text-[#007575] border border-[#AFEEEE] hover:bg-[#AFEEEE]/40 transition-colors"
                  >
                    <CornerDownRight size={13} /> Trả lời &amp; @Tag
                    {replies.length > 0 && <span>({replies.length})</span>}
                  </button>
                </div>

                {/* DANH SÁCH PHẢN HỒI BÊN DƯỚI */}
                {replies.length > 0 && (
                  <div className="pl-4 sm:pl-7 border-l-2 border-[#AFEEEE] space-y-2.5 pt-2">
                    {replies.map((rep) => {
                      const repRole = getRoleBadge(rep.author_role);
                      return (
                        <div
                          key={rep.id}
                          className="bg-white rounded-xl border border-[#AFEEEE]/75 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-black text-[#255456]">{rep.author_name}</span>
                              <span className={`text-[10px] font-bold px-2 py-0.2 rounded-full ${repRole.cls}`}>
                                {repRole.label}
                              </span>
                              <span className="text-[11px] text-gray-400">
                                • {formatRelativeTime(rep.created_at)}
                              </span>
                            </div>
                            {canDelete(rep) && (
                              <button
                                type="button"
                                onClick={() => handleDelete(rep)}
                                className="p-1 rounded text-gray-400 hover:text-red-500"
                                title="Xóa phản hồi"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>

                          <FormattedCommentText text={rep.content} />

                          <div className="flex items-center gap-3 pt-0.5">
                            <button
                              type="button"
                              onClick={() => handleToggleLike(rep)}
                              className={`inline-flex items-center gap-1 text-[11px] font-bold transition-colors ${
                                rep.likedByMe
                                  ? 'text-rose-600'
                                  : 'text-[#5F9EA0] hover:text-rose-500'
                              }`}
                            >
                              <Heart
                                size={12}
                                className={rep.likedByMe ? 'fill-rose-500 text-rose-500' : ''}
                              />
                              Thích {rep.likes > 0 ? `(${rep.likes})` : ''}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenReply(rev, rep.author_name)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008B8B] hover:underline"
                            >
                              <AtSign size={11} /> Trả lời {rep.author_name}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Ô TRẢ LỜI NHANH CÓ @TAG */}
                {isReplyingHere && (
                  <form
                    onSubmit={(e) => handleSubmitReply(e, rev)}
                    className="pl-4 sm:pl-7 border-l-2 border-[#008B8B] pt-2 space-y-2"
                  >
                    <MentionInputBox
                      value={replyText}
                      onChange={setReplyText}
                      candidates={candidates}
                      placeholder={`Trả lời ${rev.author_name}... (gõ @ để tag thêm người)`}
                      rows={2}
                      disabled={submittingReply}
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReplyTargetId(null)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-gray-500 hover:bg-gray-100"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={submittingReply || !replyText.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-black bg-[#008B8B] hover:bg-[#006D5B] text-white disabled:opacity-50"
                      >
                        <Send size={13} /> {submittingReply ? 'Đang gửi...' : 'Gửi phản hồi'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
