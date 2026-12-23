import React from 'react';
import {
  ShieldCheck,
  BookOpen,
  GraduationCap,
  School,
  User,
  Shuffle,
  AlertTriangle,
  Clock,
  Calendar,
  ArrowLeft,
} from 'lucide-react';
import { formatVietnamDateTime } from '../../utils/examGrading';

/**
 * Màn hình thông báo chuẩn bị vào phòng thi (chuẩn đẹp cho iPhone iOS, Android & Desktop)
 */
export default function QuizPreStartCard({
  exam,
  questionsCount,
  variantCode,
  loggedInUserId,
  loggedInUserName,
  loggedInUserSchool,
  detectedClassName,
  guestName,
  setGuestName,
  guestClass,
  setGuestClass,
  guestSchool,
  setGuestSchool,
  guestError,
  setGuestError,
  onStartExam,
  onGoBack,
}) {
  const shuffleDesc =
    exam.is_shuffle_questions && exam.is_shuffle_options
      ? 'Đảo câu hỏi & Đảo đáp án'
      : exam.is_shuffle_questions
      ? 'Đảo thứ tự câu hỏi'
      : 'Đảo đáp án ABCD & Đúng/Sai';

  return (
    <div className="min-h-[100dvh] bg-[#F4FAFA] flex items-center justify-center px-3.5 py-6 sm:p-6 safe-area-top safe-area-bottom">
      <div className="ios-modal-pop w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-[#AFEEEE] overflow-hidden">
        {/* Header gọn đẹp không tràn viền */}
        <div className="bg-gradient-to-br from-[#255456] via-[#007575] to-[#008B8B] px-5 py-6 sm:px-7 sm:py-7 text-white text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 bg-white/15 border border-[#7FFFD4]/40 text-[#7FFFD4] px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider">
            <ShieldCheck size={13} className="shrink-0" /> Phòng thi Onl-Learning
          </div>
          <h1 className="text-lg sm:text-2xl font-black leading-snug break-words px-1">
            {exam.title}
          </h1>
          {exam.subjects?.name && (
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#AFEEEE]">
              <BookOpen size={13} className="shrink-0" /> Môn {exam.subjects.name}
              {exam.grade ? ` • ${exam.grade}` : ''}
            </p>
          )}
        </div>

        <div className="p-5 sm:p-7 space-y-4">
          {/* THÔNG TIN THÍ SINH (ĐÃ ĐĂNG NHẬP HOẶC KHÁCH NHẬP TÊN + LỚP + TRƯỜNG) */}
          {loggedInUserId ? (
            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#F4FAFA] border border-[#AFEEEE]">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#008B8B] to-[#20B2AA] text-white font-black text-base flex items-center justify-center shrink-0">
                {(loggedInUserName || 'H').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F9EA0]">
                  Thí sinh dự thi
                </p>
                <p className="font-black text-[#255456] text-sm sm:text-base truncate">
                  {loggedInUserName || 'Học sinh'}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                  {detectedClassName && (
                    <p className="text-xs font-bold text-[#008B8B] flex items-center gap-1">
                      <GraduationCap size={13} className="shrink-0" /> Lớp {detectedClassName}
                    </p>
                  )}
                  {loggedInUserSchool && (
                    <p className="text-xs font-bold text-[#367588] flex items-center gap-1">
                      <School size={13} className="shrink-0" /> {loggedInUserSchool}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-[#F4FAFA] border border-[#AFEEEE] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-[#007575] flex items-center gap-1.5">
                  <User size={14} /> Thông tin thí sinh
                </span>
                <span className="text-[11px] font-semibold text-[#5F9EA0]">Hiện trên phiếu điểm</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => {
                    setGuestName(e.target.value);
                    if (guestError) setGuestError('');
                  }}
                  placeholder="Họ và tên của bạn *"
                  className="sm:col-span-2 w-full px-3.5 py-2.5 bg-white border border-[#5F9EA0]/45 rounded-xl text-base sm:text-sm font-semibold text-[#255456] focus:border-[#008B8B] outline-none"
                />
                <input
                  type="text"
                  value={guestClass}
                  onChange={(e) => setGuestClass(e.target.value)}
                  placeholder="Lớp (VD: 12A1)"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#5F9EA0]/45 rounded-xl text-base sm:text-sm font-semibold text-[#255456] focus:border-[#008B8B] outline-none uppercase"
                />
                <input
                  type="text"
                  value={guestSchool}
                  onChange={(e) => setGuestSchool(e.target.value)}
                  placeholder="Trường (VD: THPT Chu Văn An)"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#5F9EA0]/45 rounded-xl text-base sm:text-sm font-semibold text-[#255456] focus:border-[#008B8B] outline-none"
                />
              </div>
              {guestError && <p className="text-xs font-bold text-red-600">{guestError}</p>}
            </div>
          )}

          {/* LƯỚI THÔNG SỐ ĐỀ THI (2 CỘT CÂN ĐỐI, KHÔNG BAO GIỜ VỠ CHỮ TRÊN IPHONE) */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3.5 rounded-2xl bg-[#F4FAFA] border border-[#AFEEEE]/80 text-center">
              <p className="text-[11px] font-bold uppercase text-[#5F9EA0]">Thời lượng</p>
              <p className="text-lg sm:text-xl font-black text-[#255456] mt-0.5 whitespace-nowrap">
                {exam.duration || 45} phút
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F4FAFA] border border-[#AFEEEE]/80 text-center">
              <p className="text-[11px] font-bold uppercase text-[#5F9EA0]">Số câu hỏi</p>
              <p className="text-lg sm:text-xl font-black text-[#255456] mt-0.5 whitespace-nowrap">
                {questionsCount} câu
              </p>
            </div>

            {variantCode && (
              <div className="col-span-2 p-3.5 rounded-2xl bg-[#E8F8F8] border border-[#48D1CC]/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#008B8B] text-white flex items-center justify-center shrink-0">
                    <Shuffle size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-[#255456]">Mã đề trộn ngẫu nhiên</p>
                    <p className="text-[11px] font-semibold text-[#367588] truncate">{shuffleDesc}</p>
                  </div>
                </div>
                <span className="font-mono font-black text-xs sm:text-sm bg-white text-[#007575] border border-[#48D1CC] px-2.5 py-1 rounded-xl shrink-0 whitespace-nowrap">
                  MĐ-{variantCode}
                </span>
              </div>
            )}
          </div>

          {/* NỘI QUY PHÒNG THI */}
          <div className="rounded-2xl bg-[#FAFDFD] border border-[#AFEEEE] p-4 space-y-2.5 text-xs sm:text-sm text-[#255456]">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-amber-500 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Chống gian lận:</strong> Rời khỏi tab phòng thi quá <strong>3 lần</strong> hệ thống sẽ tự động thu bài.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <Clock size={16} className="text-[#008B8B] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Thu bài &amp; Lưu nháp tự động:</strong> Đáp án được lưu ngay trên máy chống rớt mạng; hết giờ hệ thống tự nộp.
              </p>
            </div>
            {exam.end_time && (
              <div className="flex items-start gap-2.5 text-red-600 font-semibold">
                <Calendar size={16} className="shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Hạn chót đóng đề:</strong>{' '}
                  <span className="whitespace-nowrap">{formatVietnamDateTime(exam.end_time)}</span>
                </p>
              </div>
            )}
          </div>

          {/* NÚT HÀNH ĐỘNG */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={onStartExam}
              className="ios-tap w-full min-h-[52px] rounded-2xl bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] py-3.5 px-5 text-base sm:text-lg font-black text-white shadow-lg shadow-[#48D1CC]/30"
            >
              BẮT ĐẦU LÀM BÀI NGAY
            </button>
            <button
              type="button"
              onClick={onGoBack}
              className="ios-tap w-full py-2.5 rounded-xl text-xs sm:text-sm font-bold text-[#367588] hover:text-[#008B8B] hover:bg-[#F4FAFA] inline-flex items-center justify-center gap-1.5"
            >
              <ArrowLeft size={15} /> Quay lại danh sách đề thi
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
