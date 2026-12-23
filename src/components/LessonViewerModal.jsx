import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  PlayCircle,
  Clock,
  FileText,
  ExternalLink,
  Download,
  Image as ImageIcon,
  Link2,
  Eye,
  BookOpen,
  ZoomIn,
  CheckCircle2,
  Video,
  PauseCircle,
} from 'lucide-react';
import SafeLatex from '../pages/SafeLatex';
import ImageLightboxModal from './ImageLightboxModal';
import { sanitizeExternalUrl, sanitizeMediaUrl } from '../utils/urlSanitizer';
import {
  fetchStudentClassNames,
  getLessonRequiredMinutes,
} from '../utils/courseClassTarget';
import {
  computeLessonProgressMetrics,
  fetchStudentProgressMap,
  formatMmSs,
  formatRemainingTime,
  getActiveLearnerIdentity,
  saveLessonProgressRecord,
} from '../utils/courseProgressSync';

function parseVideoEmbed(url) {
  if (!url || !url.trim()) return null;
  const clean = sanitizeExternalUrl(url.trim(), '');
  if (!clean) return null;

  // YouTube watch / youtu.be / shorts / embed
  const ytMatch = clean.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  if (ytMatch) {
    return { type: 'iframe', src: `https://www.youtube.com/embed/${ytMatch[1]}` };
  }

  // Google Drive preview
  const driveMatch = clean.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch) {
    return { type: 'iframe', src: `https://drive.google.com/file/d/${driveMatch[1]}/preview` };
  }

  // Direct MP4 / WebM / OGG
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(clean)) {
    return { type: 'video', src: clean };
  }

  return { type: 'external', src: clean };
}

function getPreviewUrl(att) {
  const url = sanitizeMediaUrl(att?.url || '', '') || sanitizeExternalUrl(att?.url || '', '');
  const name = (att?.name || '').toLowerCase();
  const type = (att?.type || '').toLowerCase();

  if (!url || url === '#') return null;
  if (type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(name)) {
    return { kind: 'image', src: url };
  }
  if (type.includes('pdf') || name.endsWith('.pdf')) {
    return { kind: 'iframe', src: url };
  }
  if (/\.(docx?|pptx?|xlsx?)$/i.test(name) && url.startsWith('http')) {
    return {
      kind: 'iframe',
      src: `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`,
    };
  }
  return null;
}

export default function LessonViewerModal({
  lesson,
  courseId = '',
  teacherName,
  initialProgress = null,
  isPreview = false,
  onProgressUpdated = null,
  onClose,
}) {
  const [lightboxState, setLightboxState] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [tabPaused, setTabPaused] = useState(false);

  // Khóa cuộn nền khi đang mở hộp thoại xem bài giảng
  useEffect(() => {
    if (!lesson || typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [lesson]);

  const requiredMinutes = getLessonRequiredMinutes(lesson);
  const requiredSeconds = requiredMinutes * 60;
  const videoInfo = parseVideoEmbed(lesson?.video_url);
  const hasVideo = Boolean(videoInfo);
  const lessonId = lesson?.id ? String(lesson.id) : '';
  const effectiveCourseId = String(courseId || lesson?.course_id || 'standalone');

  const [progressState, setProgressState] = useState(() => ({
    watchedSeconds: Number(initialProgress?.watched_seconds || 0),
    videoWatchedSeconds: Number(initialProgress?.video_watched_seconds || 0),
    videoDurationSeconds: Number(initialProgress?.video_duration_seconds || 0),
    videoPercent: Number(initialProgress?.video_percent || 0),
    videoCompleted: Boolean(initialProgress?.video_completed || false),
  }));

  const stateRef = useRef(progressState);
  const learnerRef = useRef(getActiveLearnerIdentity());
  const lastVideoTimeRef = useRef(0);
  const lastSavedSecRef = useRef(-1);
  const externalVideoOpenedRef = useRef(false);

  useEffect(() => {
    stateRef.current = progressState;
  }, [progressState]);

  // Nạp tiến độ cũ + tự lấy đúng tên lớp từ class_members nếu có
  useEffect(() => {
    if (!lessonId || isPreview) return;
    let cancelled = false;

    const hydrate = async () => {
      const identity = getActiveLearnerIdentity();
      if (!identity.studentClass && identity.isLoggedIn) {
        const classes = await fetchStudentClassNames(identity.studentId);
        if (!cancelled && classes.length > 0) {
          identity.studentClass = classes[0];
          try {
            localStorage.setItem('user_class', classes[0]);
          } catch {
            // ignore
          }
        }
      }
      learnerRef.current = identity;

      const map = await fetchStudentProgressMap(identity.studentId);
      const saved = map[lessonId];
      if (!cancelled && saved) {
        setProgressState((prev) => ({
          watchedSeconds: Math.max(prev.watchedSeconds, Number(saved.watched_seconds || 0)),
          videoWatchedSeconds: Math.max(
            prev.videoWatchedSeconds,
            Number(saved.video_watched_seconds || 0)
          ),
          videoDurationSeconds: Math.max(
            prev.videoDurationSeconds,
            Number(saved.video_duration_seconds || 0)
          ),
          videoPercent: Math.max(prev.videoPercent, Number(saved.video_percent || 0)),
          videoCompleted: Boolean(prev.videoCompleted || saved.video_completed),
        }));
      }
    };

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [lessonId, isPreview]);

  const flushProgress = useCallback(
    async (overrideState = null) => {
      if (!lessonId || isPreview) return;
      const cur = overrideState || stateRef.current;
      const learner = learnerRef.current || getActiveLearnerIdentity();

      const saved = await saveLessonProgressRecord({
        student_id: learner.studentId,
        student_name: learner.studentName,
        student_class: learner.studentClass,
        student_school: learner.studentSchool,
        course_id: effectiveCourseId,
        lesson_id: lessonId,
        watched_seconds: cur.watchedSeconds,
        required_seconds: requiredSeconds,
        has_video: hasVideo,
        video_watched_seconds: cur.videoWatchedSeconds,
        video_duration_seconds: cur.videoDurationSeconds,
        video_percent: cur.videoPercent,
        video_completed: cur.videoCompleted,
      });

      if (saved && typeof onProgressUpdated === 'function') {
        onProgressUpdated(saved);
      }
    },
    [lessonId, isPreview, effectiveCourseId, requiredSeconds, hasVideo, onProgressUpdated]
  );

  // Bộ đếm thời gian học thực tế mỗi giây (tạm dừng khi ẩn tab) + lưu tự động mỗi 10 giây
  useEffect(() => {
    if (!lessonId || isPreview) return;

    const handleVisibility = () => {
      setTabPaused(document.visibilityState !== 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;

      setProgressState((prev) => {
        const nextWatched = prev.watchedSeconds + 1;
        let nextVideoWatched = prev.videoWatchedSeconds;
        let nextVideoPct = prev.videoPercent;
        let nextVideoCompleted = prev.videoCompleted;

        // Với video nhúng iframe (YouTube / Google Drive) hoặc link video đã mở:
        // ghi nhận thời gian học sinh mở màn hình xem video thực tế
        if (
          hasVideo &&
          (videoInfo?.type === 'iframe' ||
            (videoInfo?.type === 'external' && externalVideoOpenedRef.current))
        ) {
          nextVideoWatched = Math.min(requiredSeconds, prev.videoWatchedSeconds + 1);
          nextVideoPct = Math.min(
            100,
            Math.max(prev.videoPercent, Math.round((nextVideoWatched / requiredSeconds) * 100))
          );
          if (nextVideoPct >= 85) nextVideoCompleted = true;
        }

        const next = {
          ...prev,
          watchedSeconds: nextWatched,
          videoWatchedSeconds: nextVideoWatched,
          videoPercent: nextVideoPct,
          videoCompleted: nextVideoCompleted,
        };
        stateRef.current = next;

        // Tự động đồng bộ mỗi 10 giây hoặc ngay khi vừa đủ 100% hoàn thành
        const justFinished =
          nextWatched === requiredSeconds ||
          (!prev.videoCompleted && nextVideoCompleted);
        if (justFinished || nextWatched - lastSavedSecRef.current >= 10) {
          lastSavedSecRef.current = nextWatched;
          flushProgress(next);
        }

        return next;
      });
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      flushProgress(stateRef.current);
    };
  }, [lessonId, isPreview, hasVideo, videoInfo?.type, requiredSeconds, flushProgress]);

  const handleDirectVideoMeta = (e) => {
    const dur = Math.floor(Number(e.currentTarget?.duration || 0));
    if (dur > 0) {
      setProgressState((prev) => ({
        ...prev,
        videoDurationSeconds: Math.max(prev.videoDurationSeconds, dur),
      }));
    }
  };

  const handleDirectVideoTimeUpdate = (e) => {
    if (isPreview) return;
    const vid = e.currentTarget;
    if (!vid || vid.paused) return;
    const curTime = vid.currentTime || 0;
    const dur = Math.floor(vid.duration || 0);
    const delta = curTime - lastVideoTimeRef.current;
    lastVideoTimeRef.current = curTime;

    // Chỉ cộng thời gian phát thực tế (bỏ qua thao tác kéo tua nhanh > 2.5 giây)
    if (delta > 0 && delta <= 2.5) {
      setProgressState((prev) => {
        const nextVSec = prev.videoWatchedSeconds + delta;
        const effectiveDur = dur > 0 ? dur : prev.videoDurationSeconds || requiredSeconds;
        const nextPct = Math.min(
          100,
          Math.max(prev.videoPercent, Math.round((nextVSec / Math.max(1, effectiveDur)) * 100))
        );
        const nextDone = prev.videoCompleted || nextPct >= 85;
        const next = {
          ...prev,
          videoDurationSeconds: effectiveDur,
          videoWatchedSeconds: Math.floor(nextVSec),
          videoPercent: nextPct,
          videoCompleted: nextDone,
        };
        stateRef.current = next;
        return next;
      });
    }
  };

  const handleDirectVideoEnded = (e) => {
    if (isPreview) return;
    const dur = Math.floor(Number(e.currentTarget?.duration || 0));
    setProgressState((prev) => {
      const effectiveDur = dur > 0 ? dur : prev.videoDurationSeconds || 1;
      const watchedRatio = prev.videoWatchedSeconds / Math.max(1, effectiveDur);
      // Nếu học sinh đã xem thực tế >= 65% thời lượng video mới tính là xem hết (chống tua phát cuối)
      const completed = prev.videoCompleted || watchedRatio >= 0.65;
      const next = {
        ...prev,
        videoDurationSeconds: effectiveDur,
        videoPercent: completed ? 100 : prev.videoPercent,
        videoCompleted: completed,
      };
      stateRef.current = next;
      flushProgress(next);
      return next;
    });
  };

  const handleCloseModal = () => {
    if (!isPreview) {
      flushProgress(stateRef.current);
    }
    onClose();
  };

  if (!lesson) return null;

  const metrics = computeLessonProgressMetrics({
    watchedSeconds: progressState.watchedSeconds,
    requiredSeconds,
    hasVideo,
    videoWatchedSeconds: progressState.videoWatchedSeconds,
    videoDurationSeconds: progressState.videoDurationSeconds,
    videoPercent: progressState.videoPercent,
    videoCompleted: progressState.videoCompleted,
  });

  const images = Array.isArray(lesson.image_urls)
    ? lesson.image_urls.map((u) => sanitizeMediaUrl(u)).filter(Boolean)
    : [];
  const links = Array.isArray(lesson.external_links)
    ? lesson.external_links
        .filter((l) => l && l.url)
        .map((l) => ({ ...l, url: sanitizeExternalUrl(l.url, '') }))
        .filter((l) => Boolean(l.url))
    : [];
  const attachments = Array.isArray(lesson.attachments)
    ? lesson.attachments
        .filter((a) => a && a.name)
        .map((a) => ({
          ...a,
          url: sanitizeMediaUrl(a.url, '') || sanitizeExternalUrl(a.url, '#'),
        }))
    : [];

  const effectiveAttachments =
    attachments.length > 0
      ? attachments
      : lesson.documentName
      ? [{ name: lesson.documentName, url: '#', size: 'Tài liệu mẫu', type: 'application/pdf' }]
      : [];

  const modalContent = (
    <div
      className="ios-backdrop-fade fixed inset-0 w-screen h-[100dvh] bg-black/75 backdrop-blur-sm z-[120] flex items-center justify-center p-2.5 sm:p-4 md:p-6"
      style={{ height: '100dvh' }}
      onClick={handleCloseModal}
    >
      <div
        className="ios-modal-pop bg-white rounded-3xl max-w-4xl w-full max-h-[94dvh] overflow-hidden shadow-2xl border border-[#48D1CC] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#008B8B] p-4 md:p-6 text-white flex justify-between items-start gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2 text-xs text-[#7FFFD4] font-bold mb-1.5">
              <span className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-0.5 rounded-full">
                <BookOpen size={12} /> {teacherName || lesson.teacher_name || 'Giáo viên Onl-Learning'}
              </span>
              {lesson.level && (
                <span className="bg-white/15 px-2.5 py-0.5 rounded-full">{lesson.level}</span>
              )}
              <span className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-0.5 rounded-full">
                <Clock size={12} /> Yêu cầu: {requiredMinutes} phút
              </span>
            </div>
            <h3 className="font-black text-base sm:text-lg md:text-2xl leading-snug">{lesson.title}</h3>
          </div>
          <button
            onClick={handleCloseModal}
            className="bg-white/15 hover:bg-white/25 p-2 rounded-xl transition-colors shrink-0"
            title="Đóng bài giảng & lưu tiến độ"
          >
            <X size={20} />
          </button>
        </div>

        {/* THANH TIẾN ĐỘ HỌC TẬP LIVE (20 PHÚT + TRẠNG THÁI XEM VIDEO) */}
        {!isPreview ? (
          <div className="bg-[#FAFDFD] border-b border-[#AFEEEE] px-4 md:px-6 py-3 shrink-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {metrics.isCompleted ? (
                  <span className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 font-black px-2.5 py-1 rounded-full">
                    <CheckCircle2 size={14} /> Đã hoàn thành bài giảng (100%)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 bg-[#AFEEEE]/50 text-[#006D5B] font-black px-2.5 py-1 rounded-full">
                    <Clock size={13} /> Tiến độ bài: {metrics.progressPercent}%
                  </span>
                )}

                <span className="font-bold text-[#255456]">
                  Đã học <strong>{formatMmSs(metrics.watchedSeconds)}</strong> / {requiredMinutes}:00
                </span>

                {!metrics.isCompleted && (
                  <span className="text-[#008B8B] font-bold">
                    • {formatRemainingTime(metrics.remainingSeconds)}
                  </span>
                )}

                {tabPaused && !metrics.isCompleted && (
                  <span className="inline-flex items-center gap-1 text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full text-[11px] font-bold">
                    <PauseCircle size={12} /> Tạm dừng khi rời tab
                  </span>
                )}
              </div>

              {hasVideo && (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                    metrics.videoCompleted
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-sky-50 text-sky-700 border-sky-200'
                  }`}
                >
                  <Video size={12} />
                  {metrics.videoCompleted
                    ? `Đã xem hết video (${metrics.videoPercent}%)`
                    : `Xem video: ${metrics.videoPercent}%`}
                </span>
              )}
            </div>

            <div className="w-full h-2 rounded-full bg-[#E3F3F3] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  metrics.isCompleted
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                    : 'bg-gradient-to-r from-[#008B8B] via-[#20B2AA] to-[#48D1CC]'
                }`}
                style={{ width: `${metrics.progressPercent}%` }}
              />
            </div>

            {hasVideo && metrics.watchedSeconds >= requiredSeconds && !metrics.videoCompleted && (
              <p className="text-[11px] text-amber-700 font-semibold">
                Bạn đã đủ {requiredMinutes} phút học bài — hãy xem hết video bài giảng để hệ thống chấm hoàn thành 100%!
              </p>
            )}
          </div>
        ) : (
          <div className="bg-amber-50 border-b border-amber-200 px-4 md:px-6 py-2 text-xs font-bold text-amber-800 shrink-0">
            👁️ Chế độ xem trước của Giáo viên — thời lượng hoàn thành bài này cho học sinh: {requiredMinutes} phút
            {hasVideo ? ' (yêu cầu xem video).' : '.'}
          </div>
        )}

        {/* NỘI DUNG CUỘN ĐƯỢC */}
        <div className="p-5 md:p-7 overflow-y-auto space-y-6 flex-1 custom-scrollbar bg-[#F4FAFA]/40">
          {/* 1. VIDEO BÀI GIẢNG */}
          {videoInfo ? (
            <div className="rounded-2xl overflow-hidden bg-[#122a2c] shadow-lg border border-[#AFEEEE]">
              {videoInfo.type === 'iframe' ? (
                <div className="aspect-video w-full">
                  <iframe
                    src={videoInfo.src}
                    title={lesson.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              ) : videoInfo.type === 'video' ? (
                <video
                  controls
                  className="w-full max-h-[420px] bg-black"
                  src={videoInfo.src}
                  onLoadedMetadata={handleDirectVideoMeta}
                  onTimeUpdate={handleDirectVideoTimeUpdate}
                  onEnded={handleDirectVideoEnded}
                >
                  Trình duyệt không hỗ trợ phát video trực tiếp.
                </video>
              ) : (
                <div className="p-6 text-center text-white space-y-3">
                  <PlayCircle size={48} className="mx-auto text-[#7FFFD4]" />
                  <p className="text-sm text-[#AFEEEE]">Bài giảng có liên kết video bên ngoài:</p>
                  <a
                    href={videoInfo.src}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => {
                      externalVideoOpenedRef.current = true;
                    }}
                    className="inline-flex items-center gap-2 bg-[#008B8B] hover:bg-[#20B2AA] text-white px-5 py-2.5 rounded-xl font-bold text-sm transition-colors"
                  >
                    Mở video bài giảng <ExternalLink size={15} />
                  </a>
                </div>
              )}
            </div>
          ) : null}

          {/* 2. TÓM TẮT & NỘI DUNG CHI TIẾT */}
          {(lesson.summary || lesson.content) && (
            <div className="bg-white rounded-2xl border border-[#AFEEEE]/80 p-5 space-y-3 shadow-sm">
              {lesson.summary && (
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-[#008B8B] mb-1">
                    Tóm tắt trọng tâm
                  </h4>
                  <p className="text-sm md:text-base text-[#255456] font-medium leading-relaxed">
                    {lesson.summary}
                  </p>
                </div>
              )}
              {lesson.content && (
                <div className={lesson.summary ? 'pt-3 border-t border-gray-100' : ''}>
                  <h4 className="text-xs font-black uppercase tracking-wider text-[#008B8B] mb-2">
                    Nội dung bài giảng chi tiết
                  </h4>
                  <div className="text-sm md:text-base text-gray-700 leading-relaxed whitespace-pre-line">
                    <SafeLatex>{lesson.content}</SafeLatex>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. HÌNH ẢNH MINH HỌA / BẢNG TÓM TẮT */}
          {images.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#AFEEEE]/80 p-5 space-y-3 shadow-sm">
              <h4 className="text-sm font-black text-[#255456] flex items-center gap-2">
                <ImageIcon size={17} className="text-[#008B8B]" /> Hình ảnh minh họa & Sơ đồ ({images.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {images.map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setLightboxState({
                        images: images.map((url, i) => ({ url, name: `Hình minh họa ${i + 1}` })),
                        index: idx,
                      })
                    }
                    className="group relative rounded-xl overflow-hidden border border-[#AFEEEE] bg-[#F4FAFA] text-left"
                  >
                    <img
                      src={imgUrl}
                      alt={`Hình minh họa ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-56 object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute bottom-2 right-2 bg-black/60 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <ZoomIn size={12} /> Phóng to
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 4. LIÊN KẾT THAM KHẢO / BÀI TẬP MỞ RỘNG */}
          {links.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#AFEEEE]/80 p-5 space-y-3 shadow-sm">
              <h4 className="text-sm font-black text-[#255456] flex items-center gap-2">
                <Link2 size={17} className="text-[#008B8B]" /> Liên kết học tập & Tài nguyên ({links.length})
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {links.map((lk, idx) => (
                  <a
                    key={idx}
                    href={lk.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F4FAFA] hover:bg-[#AFEEEE]/40 border border-[#AFEEEE] text-[#007575] font-bold text-sm transition-colors group"
                  >
                    <span className="truncate">{lk.label || lk.url}</span>
                    <ExternalLink size={15} className="shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* 5. TỆP TÀI LIỆU ĐÍNH KÈM (PDF, WORD, SLIDE...) */}
          {effectiveAttachments.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#AFEEEE]/80 p-5 space-y-3 shadow-sm">
              <h4 className="text-sm font-black text-[#255456] flex items-center gap-2">
                <FileText size={17} className="text-[#008B8B]" /> Tài liệu & File đính kèm ({effectiveAttachments.length})
              </h4>

              <div className="space-y-2.5">
                {effectiveAttachments.map((att, idx) => {
                  const preview = getPreviewUrl(att);
                  const hasRealUrl = att.url && att.url !== '#';

                  return (
                    <div
                      key={idx}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F4FAFA] border border-[#AFEEEE]/80"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2.5 rounded-xl bg-white border border-[#AFEEEE] text-[#008B8B] shrink-0">
                          <FileText size={18} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[#255456] truncate">{att.name}</div>
                          {att.size && <div className="text-xs text-[#5F9EA0]">{att.size}</div>}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {preview && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc(previewDoc?.name === att.name ? null : { ...preview, name: att.name })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white hover:bg-[#AFEEEE]/45 text-[#007575] border border-[#48D1CC] transition-colors"
                          >
                            <Eye size={14} /> {previewDoc?.name === att.name ? 'Ẩn xem thử' : 'Xem trực tiếp'}
                          </button>
                        )}
                        {hasRealUrl ? (
                          <a
                            href={att.url}
                            target="_blank"
                            rel="noreferrer"
                            download={att.name}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#008B8B] hover:bg-[#006D5B] text-white shadow-sm transition-colors"
                          >
                            <Download size={14} /> Tải về
                          </a>
                        ) : (
                          <span className="text-[11px] font-semibold text-[#5F9EA0] px-2.5 py-1.5 bg-white rounded-lg border border-gray-200">
                            File minh họa mẫu
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* KHUNG XEM TRỰC TIẾP TÀI LIỆU */}
              {previewDoc && (
                <div className="mt-4 rounded-2xl overflow-hidden border-2 border-[#008B8B]/40 bg-white">
                  <div className="bg-[#255456] text-white px-4 py-2 text-xs font-bold flex justify-between items-center">
                    <span className="truncate">Đang xem trực tiếp: {previewDoc.name}</span>
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(null)}
                      className="text-[#AFEEEE] hover:text-white"
                    >
                      Đóng
                    </button>
                  </div>
                  {previewDoc.kind === 'image' ? (
                    <img
                      src={previewDoc.src}
                      alt={previewDoc.name}
                      onClick={() =>
                        setLightboxState({
                          images: [{ url: previewDoc.src, name: previewDoc.name }],
                          index: 0,
                        })
                      }
                      className="w-full max-h-[500px] object-contain bg-gray-50 cursor-zoom-in"
                      title="Bấm để phóng to toàn màn hình"
                    />
                  ) : (
                    <iframe src={previewDoc.src} title={previewDoc.name} className="w-full h-[500px] border-0" />
                  )}
                </div>
              )}
            </div>
          )}

          {!videoInfo && !lesson.summary && !lesson.content && images.length === 0 && links.length === 0 && effectiveAttachments.length === 0 && (
            <div className="text-center py-10 text-gray-500 text-sm">
              Bài giảng này chưa có nội dung đính kèm.
            </div>
          )}
        </div>
      </div>

      {/* LIGHTBOX PHÓNG TO ẢNH — RENDER PORTAL ĐỘC LẬP, HIỆN NGAY CHÍNH GIỮA KHUNG NHÌN */}
      {lightboxState && (
        <ImageLightboxModal
          images={lightboxState.images}
          initialIndex={lightboxState.index}
          alt="Hình minh họa bài giảng"
          onClose={() => setLightboxState(null)}
        />
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
}
