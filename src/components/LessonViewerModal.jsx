import React, { useState } from 'react';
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
} from 'lucide-react';
import SafeLatex from '../pages/SafeLatex';

function parseVideoEmbed(url) {
  if (!url || !url.trim()) return null;
  const clean = url.trim();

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
  const url = att?.url || '';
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

export default function LessonViewerModal({ lesson, teacherName, onClose }) {
  const [lightboxImg, setLightboxImg] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);

  if (!lesson) return null;

  const videoInfo = parseVideoEmbed(lesson.video_url);
  const images = Array.isArray(lesson.image_urls) ? lesson.image_urls.filter(Boolean) : [];
  const links = Array.isArray(lesson.external_links)
    ? lesson.external_links.filter((l) => l && l.url)
    : [];
  const attachments = Array.isArray(lesson.attachments) ? lesson.attachments.filter((a) => a && a.name) : [];

  // Hỗ trợ tương thích ngược bài giảng mẫu cũ có trường documentName
  const effectiveAttachments =
    attachments.length > 0
      ? attachments
      : lesson.documentName
      ? [{ name: lesson.documentName, url: '#', size: 'Tài liệu mẫu', type: 'application/pdf' }]
      : [];

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[120] flex items-center justify-center p-3 md:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-hidden shadow-2xl border border-[#48D1CC] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* HEADER */}
        <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#008B8B] p-5 md:p-6 text-white flex justify-between items-start gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2 text-xs text-[#7FFFD4] font-bold mb-1.5">
              <span className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-0.5 rounded-full">
                <BookOpen size={12} /> {teacherName || lesson.teacher_name || 'Giáo viên Onl-Learning'}
              </span>
              {lesson.level && (
                <span className="bg-white/15 px-2.5 py-0.5 rounded-full">{lesson.level}</span>
              )}
              {lesson.duration && (
                <span className="inline-flex items-center gap-1 bg-white/15 px-2.5 py-0.5 rounded-full">
                  <Clock size={12} /> {lesson.duration}
                </span>
              )}
            </div>
            <h3 className="font-black text-lg md:text-2xl leading-snug">{lesson.title}</h3>
          </div>
          <button
            onClick={onClose}
            className="bg-white/15 hover:bg-white/25 p-2 rounded-xl transition-colors shrink-0"
            title="Đóng bài giảng"
          >
            <X size={20} />
          </button>
        </div>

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
                <video controls className="w-full max-h-[420px] bg-black" src={videoInfo.src}>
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
                    onClick={() => setLightboxImg(imgUrl)}
                    className="group relative rounded-xl overflow-hidden border border-[#AFEEEE] bg-[#F4FAFA] text-left"
                  >
                    <img
                      src={imgUrl}
                      alt={`Hình minh họa ${idx + 1}`}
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
                    <img src={previewDoc.src} alt={previewDoc.name} className="w-full max-h-[500px] object-contain bg-gray-50" />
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

      {/* LIGHTBOX PHÓNG TO ẢNH */}
      {lightboxImg && (
        <div
          className="fixed inset-0 bg-black/90 z-[140] flex items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImg(null)}
            className="absolute top-5 right-5 bg-white/20 hover:bg-white/35 text-white p-2.5 rounded-full"
          >
            <X size={22} />
          </button>
          <img
            src={lightboxImg}
            alt="Phóng to"
            className="max-w-full max-h-[90vh] rounded-2xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
