import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Play,
  Clock,
  BookOpen,
  User,
  FileText,
  Globe,
  UploadCloud,
  X,
  Search,
  Sparkles,
  CalendarClock,
  Lock,
  CheckCircle2,
  Eye,
  BarChart3,
  LogIn,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { getExamWindowStatus, formatVietnamDateTime } from '../utils/examGrading';

function GuestInfoModal({ roomCode, onClose, navigate }) {
  const [guestInfo, setGuestInfo] = useState({ name: '', classStr: '', email: '' });

  const handleStartExam = () => {
    if (!guestInfo.name || !guestInfo.classStr) {
      alert('⚠️ Vui lòng điền Họ Tên và Lớp để ghi nhận kết quả thi!');
      return;
    }

    sessionStorage.setItem(
      'current_guest',
      JSON.stringify({
        id: `guest_${Date.now()}`,
        name: guestInfo.name,
        class: guestInfo.classStr,
        email: guestInfo.email || 'Không cung cấp',
        isGuest: true,
      })
    );
    navigate(`/quiz/${roomCode}`);
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
      <div className="bg-white rounded-3xl p-8 w-full max-w-md relative shadow-2xl border border-[#AFEEEE]">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-gray-400 hover:text-red-500 bg-gray-50 hover:bg-red-50 p-2 rounded-full transition-all"
        >
          <X size={18} />
        </button>

        <div className="w-16 h-16 bg-[#AFEEEE]/50 text-[#008B8B] rounded-full flex items-center justify-center mx-auto mb-4">
          <User size={32} />
        </div>
        <h2 className="text-2xl font-black text-center text-[#255456] mb-2">Thông tin thí sinh</h2>
        <p className="text-sm text-center text-gray-500 mb-5 border-b pb-5">
          Điền thông tin để vào làm bài cho mã đề{' '}
          <strong className="text-[#008B8B] uppercase">{roomCode}</strong>. Hoặc{' '}
          <Link to="/auth" className="text-[#008B8B] font-bold underline">
            đăng nhập tài khoản
          </Link>{' '}
          để lưu lịch sử lâu dài.
        </p>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-[#255456] mb-1">Họ và tên *</label>
            <input
              type="text"
              required
              onChange={(e) => setGuestInfo({ ...guestInfo, name: e.target.value })}
              className="w-full px-4 py-3 border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none"
              placeholder="VD: Nguyễn Văn A"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-[#255456] mb-1">Lớp học *</label>
            <input
              type="text"
              required
              onChange={(e) => setGuestInfo({ ...guestInfo, classStr: e.target.value })}
              className="w-full px-4 py-3 border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none uppercase"
              placeholder="VD: 12A1"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-[#255456] mb-1">Email (Tùy chọn)</label>
            <input
              type="email"
              onChange={(e) => setGuestInfo({ ...guestInfo, email: e.target.value })}
              className="w-full px-4 py-3 border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none"
              placeholder="Dùng để nhận kết quả thi"
            />
          </div>

          <button
            onClick={handleStartExam}
            className="w-full bg-[#008B8B] text-white font-bold text-lg py-4 rounded-xl hover:bg-[#006D5B] shadow-lg transition-all mt-2"
          >
            BẮT ĐẦU THI NGAY
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PracticeExams() {
  const navigate = useNavigate();
  const [examCode, setExamCode] = useState('');
  const [showGuestModal, setShowGuestModal] = useState(false);

  const [subjects, setSubjects] = useState([]);
  const [publicExams, setPublicExams] = useState([]);
  const [history, setHistory] = useState([]);
  const [activeSubject, setActiveSubject] = useState('all');
  const [historySubject, setHistorySubject] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  const currentUserId = localStorage.getItem('user_id');

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [{ data: subData }, { data: examData }] = await Promise.all([
          supabase.from('subjects').select('*').order('created_at', { ascending: true }),
          supabase
            .from('exams')
            .select('*, subjects(id, name)')
            .eq('is_public', true)
            .order('created_at', { ascending: false }),
        ]);

        if (subData) setSubjects(subData);
        if (examData) setPublicExams(examData);

        if (currentUserId) {
          const { data: histData } = await supabase
            .from('student_attempts')
            .select('id, exam_id, total_score, end_time, exams ( id, title, subject_id, total_questions, subjects ( id, name ) )')
            .eq('student_id', currentUserId)
            .order('end_time', { ascending: false });
          if (histData) setHistory(histData);
        }
      } catch (err) {
        console.error('Lỗi tải dữ liệu luyện đề:', err);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [currentUserId]);

  const handleJoinExam = (e) => {
    e.preventDefault();
    if (!examCode.trim()) return alert('Vui lòng nhập mã đề thi!');
    if (!currentUserId) {
      setShowGuestModal(true);
    } else {
      navigate(`/quiz/${examCode.trim()}`);
    }
  };

  // Bản đồ các đề đã làm của học sinh hiện tại -> bấm vào sẽ mở ngay bài chữa lỗi sai
  const attemptedByExamId = useMemo(() => {
    const map = {};
    for (const item of history) {
      if (item.exam_id && !map[item.exam_id]) {
        map[item.exam_id] = item;
      }
    }
    return map;
  }, [history]);

  const filteredExams = publicExams.filter((exam) => {
    const matchSub = activeSubject === 'all' || exam.subject_id === activeSubject;
    const matchSearch =
      !searchTerm.trim() || exam.title.toLowerCase().includes(searchTerm.trim().toLowerCase());
    return matchSub && matchSearch;
  });

  // Danh sách môn học xuất hiện trong Lịch sử làm bài + thống kê từng môn
  const historySubjectsSummary = useMemo(() => {
    const map = new Map();
    for (const item of history) {
      const subId = item.exams?.subjects?.id || item.exams?.subject_id || 'other';
      const subName = item.exams?.subjects?.name || 'Môn khác';
      if (!map.has(subId)) {
        map.set(subId, { id: subId, name: subName, count: 0, totalScore: 0 });
      }
      const entry = map.get(subId);
      entry.count += 1;
      entry.totalScore += Number(item.total_score || 0);
    }
    return Array.from(map.values()).map((entry) => ({
      ...entry,
      avg: entry.count > 0 ? (entry.totalScore / entry.count).toFixed(2) : '0.00',
    }));
  }, [history]);

  const filteredHistory = useMemo(() => {
    if (historySubject === 'all') return history;
    return history.filter((item) => {
      const subId = item.exams?.subjects?.id || item.exams?.subject_id || 'other';
      return subId === historySubject;
    });
  }, [history, historySubject]);

  const historyStats = useMemo(() => {
    if (filteredHistory.length === 0) return { count: 0, avg: '0.00', best: '0.00' };
    const scores = filteredHistory.map((h) => Number(h.total_score || 0));
    const sum = scores.reduce((a, b) => a + b, 0);
    return {
      count: filteredHistory.length,
      avg: (sum / filteredHistory.length).toFixed(2),
      best: Math.max(...scores).toFixed(2),
    };
  }, [filteredHistory]);

  return (
    <div className="max-w-[1400px] mx-auto px-4 lg:px-6 py-8 space-y-12">
      {/* BANNER NHẬP MÃ PHÒNG THI */}
      <section className="relative rounded-3xl overflow-hidden shadow-xl">
        <img
          src="/images/hero-home-bg.jpg"
          alt="Luyện Đề Banner"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#255456]/92 via-[#007575]/85 to-[#20B2AA]/75" />

        <div className="relative z-10 p-8 md:p-14 text-center text-white space-y-5">
          <div className="inline-flex items-center gap-2 bg-white/15 border border-[#7FFFD4]/40 text-[#7FFFD4] px-4 py-1.5 rounded-full text-xs font-bold">
            <Sparkles size={14} /> Phòng thi trắc nghiệm trực tuyến Onl-Learning
          </div>
          <h1 className="text-3xl md:text-4xl font-black tracking-tight">
            Nhập Mã Đề Hoặc Chọn Đề Luyện Tập Tự Do
          </h1>
          <p className="text-[#AFEEEE] max-w-2xl mx-auto text-sm md:text-base">
            Hỗ trợ đề PDF, Word & LaTeX KaTeX, kiểm soát khung giờ mở/đóng đề thi nghiêm ngặt và tự động chấm điểm kèm chỉ lỗi sai chi tiết.
          </p>

          <form
            onSubmit={handleJoinExam}
            className="max-w-2xl mx-auto flex flex-col sm:flex-row gap-3 bg-white p-2 rounded-2xl shadow-2xl"
          >
            <input
              type="text"
              placeholder="Nhập mã đề thi (VD: 123e4567...)"
              value={examCode}
              onChange={(e) => setExamCode(e.target.value)}
              className="flex-1 px-5 py-3.5 rounded-xl text-[#255456] focus:outline-none font-mono text-base placeholder-gray-400 bg-transparent"
            />
            <button
              type="submit"
              className="bg-[#008B8B] text-white px-8 py-3.5 rounded-xl font-bold text-base hover:bg-[#006D5B] flex items-center justify-center gap-2 shadow-md transition-all whitespace-nowrap"
            >
              <Play fill="currentColor" size={18} /> VÀO THI
            </button>
          </form>
        </div>
      </section>

      {/* KHO ĐỀ CÔNG ĐỒNG TỪ SUPABASE */}
      <section className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-black text-[#255456] flex items-center gap-2.5">
              <Globe className="text-[#20B2AA]" size={30} /> Kho Đề Thi Tự Do
            </h2>
            <p className="text-gray-500 text-sm md:text-base mt-1">
              Luyện tập miễn phí với các đề thi công khai — tự động khóa khi chưa đến giờ hoặc đã hết hạn nộp
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search size={17} className="absolute left-3.5 top-3 text-[#5F9EA0]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm tên đề thi..."
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
              />
            </div>
            {(localStorage.getItem('user_role') === 'teacher' ||
              localStorage.getItem('user_role') === 'super_admin') && (
              <Link
                to="/admin/smart-upload"
                className="inline-flex items-center justify-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm whitespace-nowrap transition-colors"
              >
                <UploadCloud size={16} /> Đăng Đề Thi Mới
              </Link>
            )}
          </div>
        </div>

        {/* Bộ lọc môn học */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveSubject('all')}
            className={`px-4 py-2 rounded-xl text-sm font-bold border transition-all ${
              activeSubject === 'all'
                ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-sm'
                : 'bg-white text-[#255456] border-[#AFEEEE] hover:bg-[#AFEEEE]/35'
            }`}
          >
            Tất cả ({publicExams.length})
          </button>
          {subjects.map((sub) => (
            <button
              key={sub.id}
              onClick={() => setActiveSubject(sub.id)}
              className={`px-4 py-2 rounded-xl text-sm font-bold border transition-all ${
                activeSubject === sub.id
                  ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-sm'
                  : 'bg-white text-[#255456] border-[#AFEEEE] hover:bg-[#AFEEEE]/35'
              }`}
            >
              {sub.name}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-16 text-[#008B8B] font-bold">Đang tải danh sách đề thi...</div>
        ) : filteredExams.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-[#5F9EA0]/50 p-14 text-center space-y-3">
            <FileText size={48} className="mx-auto text-[#5F9EA0]/50" />
            <p className="text-gray-500 font-medium">Chưa có đề thi công khai phù hợp bộ lọc này.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredExams.map((exam) => {
              const win = getExamWindowStatus(exam);
              const existingAttempt = attemptedByExamId[exam.id];
              const isLocked = !existingAttempt && (win.status === 'before' || win.status === 'after');

              const handleOpenExam = () => {
                if (existingAttempt) {
                  navigate(`/result?attemptId=${existingAttempt.id}`);
                  return;
                }
                navigate(`/quiz/${exam.id}`);
              };

              return (
                <div
                  key={exam.id}
                  onClick={handleOpenExam}
                  className={`bg-white p-6 rounded-3xl border shadow-sm transition-all group relative overflow-hidden flex flex-col cursor-pointer ${
                    isLocked
                      ? 'border-gray-200 opacity-85 hover:opacity-100'
                      : 'border-[#AFEEEE]/80 hover:shadow-xl hover:border-[#00CED1]'
                  }`}
                >
                  {/* BADGE TRẠNG THÁI GÓC PHẢI */}
                  {existingAttempt ? (
                    <div className="absolute top-0 right-0 bg-[#006D5B] text-white text-xs font-black uppercase tracking-wider px-4 py-1.5 rounded-bl-2xl flex items-center gap-1">
                      <CheckCircle2 size={13} /> Đã làm: {existingAttempt.total_score}đ
                    </div>
                  ) : win.status === 'before' ? (
                    <div className="absolute top-0 right-0 bg-amber-500 text-white text-xs font-black uppercase tracking-wider px-4 py-1.5 rounded-bl-2xl flex items-center gap-1">
                      <Lock size={13} /> Chưa mở
                    </div>
                  ) : win.status === 'after' ? (
                    <div className="absolute top-0 right-0 bg-red-600 text-white text-xs font-black uppercase tracking-wider px-4 py-1.5 rounded-bl-2xl flex items-center gap-1">
                      <Lock size={13} /> Đã hết hạn
                    </div>
                  ) : (
                    <div className="absolute top-0 right-0 bg-gradient-to-r from-[#20B2AA] to-[#006D5B] text-white text-xs font-black uppercase tracking-wider px-4 py-1.5 rounded-bl-2xl">
                      Đang mở
                    </div>
                  )}

                  <div className="flex items-center gap-3 mb-4">
                    <div className="bg-[#AFEEEE]/45 p-3 rounded-2xl text-[#008B8B] group-hover:scale-110 transition-transform">
                      <BookOpen size={22} />
                    </div>
                    <span className="text-xs font-bold text-[#007575] bg-[#AFEEEE]/45 px-3 py-1 rounded-full">
                      {exam.subjects?.name || 'Chưa phân loại'}
                    </span>
                  </div>

                  <h3 className="font-bold text-lg text-[#255456] mb-4 line-clamp-2 group-hover:text-[#008B8B] transition-colors">
                    {exam.title}
                  </h3>

                  <div className="text-sm text-gray-500 space-y-2 mb-5 flex-1">
                    <p className="flex justify-between border-b border-gray-50 pb-1.5">
                      Khối lớp: <span className="font-bold text-[#255456]">{exam.grade || 'Chung'}</span>
                    </p>
                    <p className="flex justify-between border-b border-gray-50 pb-1.5">
                      Thời gian: <span className="font-bold text-[#255456]">{exam.duration} phút</span>
                    </p>
                    <p className="flex justify-between">
                      Số lượng: <span className="font-bold text-[#255456]">{exam.total_questions} câu</span>
                    </p>

                    {(exam.start_time || exam.end_time) && (
                      <div className="mt-3 pt-2.5 border-t border-[#AFEEEE]/60 bg-[#F4FAFA] rounded-xl p-2.5 text-xs space-y-1">
                        {exam.start_time && (
                          <div className="flex items-center justify-between text-[#367588]">
                            <span className="inline-flex items-center gap-1 font-semibold">
                              <CalendarClock size={13} /> Mở đề:
                            </span>
                            <span className="font-bold text-[#255456]">
                              {formatVietnamDateTime(exam.start_time)}
                            </span>
                          </div>
                        )}
                        {exam.end_time && (
                          <div className="flex items-center justify-between text-[#367588]">
                            <span className="inline-flex items-center gap-1 font-semibold">
                              <Clock size={13} /> Hạn chót:
                            </span>
                            <span
                              className={`font-bold ${
                                win.status === 'after' ? 'text-red-600' : 'text-[#008B8B]'
                              }`}
                            >
                              {formatVietnamDateTime(exam.end_time)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {existingAttempt ? (
                    <button className="w-full py-3.5 bg-[#7FFFD4]/35 text-[#006D5B] border border-[#20B2AA]/50 font-bold rounded-xl group-hover:bg-[#006D5B] group-hover:text-white transition-all flex items-center justify-center gap-2">
                      <Eye size={16} /> Xem lại lỗi sai & đáp án
                    </button>
                  ) : win.status === 'before' ? (
                    <button className="w-full py-3.5 bg-amber-50 text-amber-700 border border-amber-200 font-bold rounded-xl flex items-center justify-center gap-2">
                      <Lock size={15} /> Chưa đến giờ mở đề
                    </button>
                  ) : win.status === 'after' ? (
                    <button className="w-full py-3.5 bg-red-50 text-red-700 border border-red-200 font-bold rounded-xl flex items-center justify-center gap-2">
                      <Lock size={15} /> Đã hết hạn làm bài
                    </button>
                  ) : (
                    <button className="w-full py-3.5 bg-[#F4FAFA] text-[#255456] font-bold rounded-xl group-hover:bg-[#008B8B] group-hover:text-white transition-all flex items-center justify-center gap-2">
                      Bắt đầu làm bài <Play size={16} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* LỊCH SỬ LÀM BÀI LỌC THEO TỪNG MÔN */}
      <section id="history" className="border-t-2 border-dashed border-[#5F9EA0]/35 pt-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black text-[#255456] flex items-center gap-2.5">
              <Clock className="text-[#008B8B]" size={28} /> Lịch Sử Làm Bài Theo Từng Môn
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Bấm vào bất kỳ bài thi nào bên dưới để mở lại toàn bộ câu sai, câu đúng và lời giải chi tiết
            </p>
          </div>
          {history.length > 0 && (
            <Link
              to={`/result?attemptId=${history[0].id}`}
              className="text-sm font-bold text-[#008B8B] hover:underline whitespace-nowrap"
            >
              Xem bài làm gần nhất →
            </Link>
          )}
        </div>

        {!currentUserId ? (
          <div className="bg-white rounded-3xl border border-[#AFEEEE] p-10 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[#AFEEEE]/45 text-[#008B8B] flex items-center justify-center mx-auto">
              <LogIn size={30} />
            </div>
            <h3 className="text-xl font-black text-[#255456]">
              Đăng nhập để lưu Lịch sử làm bài & Xem lỗi sai theo từng môn
            </h3>
            <p className="text-sm text-gray-500 max-w-lg mx-auto">
              Bạn vẫn có thể thi tự do không cần đăng nhập, nhưng nếu đăng ký tài khoản Học Sinh miễn phí, hệ thống sẽ tự động lưu toàn bộ bảng điểm và lỗi sai theo từng môn học.
            </p>
            <Link
              to="/auth"
              className="inline-flex items-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-6 py-3 rounded-xl font-bold shadow-md transition-colors"
            >
              <LogIn size={18} /> Đăng nhập / Đăng ký Học Sinh
            </Link>
          </div>
        ) : history.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-3xl border border-[#AFEEEE]/70">
            <FileText className="mx-auto text-[#5F9EA0]/50 mb-3" size={48} />
            <p className="text-gray-500 font-medium">
              Bạn chưa có lượt nộp bài nào trong tài khoản hiện tại. Hãy chọn một đề thi phía trên để bắt đầu!
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* BỘ LỌC LỊCH SỬ THEO TỪNG MÔN */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setHistorySubject('all')}
                className={`px-4 py-2 rounded-xl text-sm font-bold border transition-all ${
                  historySubject === 'all'
                    ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-sm'
                    : 'bg-white text-[#255456] border-[#AFEEEE] hover:bg-[#AFEEEE]/35'
                }`}
              >
                Tất cả các môn ({history.length})
              </button>
              {historySubjectsSummary.map((sub) => (
                <button
                  key={sub.id}
                  onClick={() => setHistorySubject(sub.id)}
                  className={`px-4 py-2 rounded-xl text-sm font-bold border transition-all flex items-center gap-2 ${
                    historySubject === sub.id
                      ? 'bg-[#008B8B] text-white border-[#008B8B] shadow-sm'
                      : 'bg-white text-[#255456] border-[#AFEEEE] hover:bg-[#AFEEEE]/35'
                  }`}
                >
                  <span>{sub.name}</span>
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded-md ${
                      historySubject === sub.id
                        ? 'bg-white/20 text-white'
                        : 'bg-[#AFEEEE]/60 text-[#007575]'
                    }`}
                  >
                    {sub.count} bài • TB {sub.avg}đ
                  </span>
                </button>
              ))}
            </div>

            {/* THỐNG KÊ NHANH THEO MÔN ĐANG CHỌN */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 flex items-center gap-3.5">
                <div className="p-3 rounded-xl bg-[#AFEEEE]/45 text-[#008B8B]">
                  <FileText size={22} />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#5F9EA0] uppercase">Số bài đã nộp</div>
                  <div className="text-2xl font-black text-[#255456]">{historyStats.count} bài</div>
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 flex items-center gap-3.5">
                <div className="p-3 rounded-xl bg-[#7FFFD4]/35 text-[#006D5B]">
                  <BarChart3 size={22} />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#5F9EA0] uppercase">Điểm trung bình</div>
                  <div className="text-2xl font-black text-[#008B8B]">{historyStats.avg} / 10</div>
                </div>
              </div>
              <div className="bg-white rounded-2xl border border-[#AFEEEE] p-4 flex items-center gap-3.5">
                <div className="p-3 rounded-xl bg-amber-50 text-amber-600">
                  <CheckCircle2 size={22} />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#5F9EA0] uppercase">Điểm cao nhất</div>
                  <div className="text-2xl font-black text-[#006D5B]">{historyStats.best} / 10</div>
                </div>
              </div>
            </div>

            {/* DANH SÁCH BÀI ĐÃ LÀM (CLICK MỞ XEM LỖI SAI) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredHistory.map((item) => {
                const scoreNum = Number(item.total_score || 0);
                const scoreColor =
                  scoreNum >= 8
                    ? 'text-[#006D5B] bg-[#7FFFD4]/25 border-[#20B2AA]/50'
                    : scoreNum >= 5
                    ? 'text-amber-700 bg-amber-50 border-amber-200'
                    : 'text-red-600 bg-red-50 border-red-200';

                return (
                  <div
                    key={item.id}
                    onClick={() => navigate(`/result?attemptId=${item.id}`)}
                    className="bg-white p-5 rounded-2xl shadow-sm border border-[#AFEEEE]/80 hover:border-[#008B8B] hover:shadow-md transition-all cursor-pointer flex items-center justify-between gap-4 group"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="bg-[#AFEEEE]/45 text-[#008B8B] p-3 rounded-2xl shrink-0">
                        <FileText size={22} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#AFEEEE]/50 text-[#007575]">
                            {item.exams?.subjects?.name || 'Môn khác'}
                          </span>
                          <span className="text-xs text-gray-400">
                            {formatVietnamDateTime(item.end_time)}
                          </span>
                        </div>
                        <h3 className="font-bold text-base text-[#255456] group-hover:text-[#008B8B] line-clamp-1 transition-colors">
                          {item.exams?.title || 'Đề thi đã bị xóa'}
                        </h3>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#008B8B] mt-2 group-hover:translate-x-0.5 transition-transform">
                          <Eye size={13} /> Xem lỗi sai & lời giải chi tiết →
                        </span>
                      </div>
                    </div>

                    <div className={`text-center shrink-0 px-4 py-2.5 rounded-2xl border ${scoreColor}`}>
                      <span className="block text-2xl font-black leading-none">{item.total_score}</span>
                      <span className="text-[10px] font-bold uppercase opacity-80">Điểm</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {showGuestModal && (
        <GuestInfoModal
          roomCode={examCode.trim()}
          onClose={() => setShowGuestModal(false)}
          navigate={navigate}
        />
      )}
    </div>
  );
}
