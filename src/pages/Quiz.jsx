import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import SafeLatex from './SafeLatex';
import { Clock, AlertTriangle, Calendar, Lock } from 'lucide-react';
import { Worker, Viewer } from '@react-pdf-viewer/core';
import { defaultLayoutPlugin } from '@react-pdf-viewer/default-layout';
import '@react-pdf-viewer/core/lib/styles/index.css';
import '@react-pdf-viewer/default-layout/lib/styles/index.css';
import {
  formatVietnamDateTime,
  getExamWindowStatus,
  gradeExam,
  normalizeExamQuestions,
} from '../utils/examGrading';

const shuffleArray = (array) => {
  const newArr = [...array];
  for (let i = newArr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
  }
  return newArr;
};

const QuestionInput = ({ q, index, answers, handleSelect, isFullMode }) => {
  const type = q?.question_bank?.question_type;
  const data = q?.question_bank;

  if (type === 'fill_blank') {
    return (
      <input
        type="text"
        value={answers[index + 1] || ''}
        onChange={(e) => handleSelect(index + 1, e.target.value)}
        placeholder="Nhập câu trả lời..."
        className="w-full px-5 py-3 border-2 border-[#48D1CC] rounded-xl outline-none focus:border-[#008B8B] font-bold text-[#255456] text-lg bg-[#AFEEEE]/20 shadow-inner"
      />
    );
  }

  if (type === 'true_false') {
    return (
      <div className={`space-y-3 w-full ${isFullMode ? 'max-w-full' : ''}`}>
        {['A', 'B', 'C', 'D'].map((label, i) => (
          <div key={label} className={`flex ${isFullMode ? 'flex-col lg:flex-row lg:items-center' : 'items-center'} justify-between bg-[#F4FAFA] p-4 rounded-xl border border-[#AFEEEE]/70 gap-4`}>
            <div className="flex-1 text-base text-[#255456] flex items-start overflow-x-auto custom-scrollbar">
              <span className="font-bold text-[#008B8B] mr-3 text-lg shrink-0 mt-[-2px]">{label}.</span>
              {isFullMode && <div className="flex-1"><SafeLatex>{data?.[`opt_${label.toLowerCase()}`]}</SafeLatex></div>}
            </div>
            <div className="flex gap-2 shrink-0">
              {['T', 'F'].map((val) => (
                <button
                  key={val}
                  onClick={() => {
                    const currentArr = (answers[index + 1] || '?,?,?,?').split(',');
                    currentArr[i] = val;
                    handleSelect(index + 1, currentArr.join(','));
                  }}
                  className={`px-6 py-2.5 rounded-lg font-bold text-sm transition-all ${
                    answers[index + 1]?.split(',')[i] === val
                      ? 'bg-[#367588] text-white shadow-md scale-105'
                      : 'bg-white border-2 border-gray-200 text-gray-500 hover:border-[#48D1CC]'
                  }`}
                >
                  {val === 'T' ? 'Đúng' : 'Sai'}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`grid gap-3 ${isFullMode ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-4 sm:flex sm:space-x-3'}`}>
      {['A', 'B', 'C', 'D'].map((opt) => (
        <button
          key={opt}
          onClick={() => handleSelect(index + 1, opt)}
          className={`flex transition-all border-2 ${
            isFullMode ? 'items-start p-4 rounded-2xl text-left' : 'items-center h-12 w-full sm:w-12 rounded-xl justify-center'
          } ${
            answers[index + 1] === opt
              ? 'border-[#008B8B] bg-[#008B8B] text-white shadow-lg shadow-[#48D1CC]/30 scale-105'
              : 'border-gray-200 text-gray-600 bg-white hover:bg-[#AFEEEE]/25 hover:border-[#48D1CC]'
          }`}
        >
          <span className={`${isFullMode ? 'shrink-0 mt-0.5 mr-4 bg-[#AFEEEE]/45 text-[#255456] w-8 h-8 rounded-full flex items-center justify-center font-black' : 'font-bold'}`}>
            {opt}
          </span>
          {isFullMode && (
            <div className="flex-1 overflow-x-auto custom-scrollbar font-medium">
              <SafeLatex>{data?.[`opt_${opt.toLowerCase()}`]}</SafeLatex>
            </div>
          )}
        </button>
      ))}
    </div>
  );
};

export default function Quiz() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [exam, setExam] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isStarted, setIsStarted] = useState(false);
  const [violations, setViolations] = useState(0);
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const [windowLock, setWindowLock] = useState(null); // { status: 'before' | 'after', startDate, endDate }

  const answersRef = useRef(answers);
  const questionsRef = useRef(questions);
  const examRef = useRef(exam);
  const hasSubmittedRef = useRef(false);

  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { questionsRef.current = questions; }, [questions]);
  useEffect(() => { examRef.current = exam; }, [exam]);

  const defaultLayoutPluginInstance = defaultLayoutPlugin();

  const submitExamInternal = useCallback(async (isAutoSubmit = false, reasonText = '') => {
    if (hasSubmittedRef.current) return;
    if (!isAutoSubmit && !window.confirm('Xác nhận nộp bài?')) return;

    const currentExam = examRef.current;
    // Chặn nộp trễ quá giờ đóng đề (cho phép trễ mạng tối đa 15 giây với auto-submit)
    if (currentExam?.end_time) {
      const endMs = new Date(currentExam.end_time).getTime();
      if (!isAutoSubmit && Date.now() > endMs + 5000) {
        alert('❌ Đã quá giờ đóng đề thi! Hệ thống không chấp nhận nộp bài trễ.');
        navigate('/exams');
        return;
      }
    }

    hasSubmittedRef.current = true;
    setLoading(true);

    const realUserId = localStorage.getItem('user_id');
    const guestData = JSON.parse(sessionStorage.getItem('current_guest') || 'null');
    const studentId = realUserId || (guestData ? guestData.id : `guest_${Date.now()}`);

    const currentQuestions = questionsRef.current;
    const currentAnswers = answersRef.current;
    const graded = gradeExam(currentQuestions, currentAnswers);

    let savedAttemptId = null;
    try {
      const { data: inserted } = await supabase
        .from('student_attempts')
        .insert([
          {
            exam_id: id,
            student_id: studentId,
            status: 'submitted',
            total_score: graded.score,
            end_time: new Date().toISOString(),
            answers_json: {
              studentAnswers: currentAnswers,
              questionIds: currentQuestions.map((q) => q.question_id),
            },
          },
        ])
        .select('id');
      savedAttemptId = inserted?.[0]?.id || null;
    } catch (error) {
      console.error('Lỗi lưu lượt thi lên Supabase:', error);
    }

    if (reasonText) alert(reasonText);

    navigate(savedAttemptId ? `/result?attemptId=${savedAttemptId}` : '/result', {
      state: {
        score: graded.score,
        correct: graded.correctCount,
        wrong: graded.wrongCount,
        unanswered: graded.unansweredCount,
        total: graded.total,
        questions: currentQuestions,
        studentAnswers: currentAnswers,
        examTitle: currentExam?.title,
        subjectName: currentExam?.subjects?.name || '',
        pdfUrl:
          currentExam?.pdf_url && !currentExam.pdf_url.toLowerCase().endsWith('.tex')
            ? currentExam.pdf_url
            : '',
        submittedAt: new Date().toISOString(),
      },
    });
  }, [id, navigate]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const realUserId = localStorage.getItem('user_id');
        let guestData = JSON.parse(sessionStorage.getItem('current_guest') || 'null');

        if (!realUserId && !guestData) {
          guestData = {
            id: `guest_${Date.now()}`,
            name: 'Thí sinh (Tự do)',
            class: 'Tự do',
            email: 'Không cung cấp',
            isGuest: true,
          };
          sessionStorage.setItem('current_guest', JSON.stringify(guestData));
        }

        const studentId = realUserId || guestData.id;

        // 1. Kiểm tra nếu người dùng đã làm đề này rồi -> mở lại kết quả đầy đủ kèm lỗi sai!
        if (realUserId) {
          const { data: existingAttempt } = await supabase
            .from('student_attempts')
            .select('id')
            .eq('exam_id', id)
            .eq('student_id', studentId)
            .order('end_time', { ascending: false })
            .limit(1)
            .maybeSingle();

          if (existingAttempt?.id) {
            navigate(`/result?attemptId=${existingAttempt.id}`, { replace: true });
            return;
          }
        }

        const { data: exData, error: exError } = await supabase
          .from('exams')
          .select('*, subjects(name)')
          .eq('id', id)
          .single();
        if (exError) throw exError;
        setExam(exData);

        // 2. KIỂM TRA LỊCH GIỜ MỞ / ĐÓNG ĐỀ THI (KỂ CẢ HẠN NỘP THEO LỚP NẾU CÓ)
        let effectiveExam = exData;
        if (realUserId) {
          const { data: memberRows } = await supabase
            .from('class_members')
            .select('class_id')
            .eq('student_id', realUserId);
          const classIds = (memberRows || []).map((m) => m.class_id);
          if (classIds.length > 0) {
            const { data: assignRows } = await supabase
              .from('exam_assignments')
              .select('deadline')
              .eq('exam_id', id)
              .in('class_id', classIds);
            const deadlines = (assignRows || [])
              .map((r) => r.deadline)
              .filter(Boolean)
              .map((d) => new Date(d).getTime())
              .filter((ms) => !Number.isNaN(ms));
            if (deadlines.length > 0) {
              const latestClassDeadline = Math.max(...deadlines);
              const existingEndMs = exData.end_time ? new Date(exData.end_time).getTime() : null;
              if (!existingEndMs || latestClassDeadline < existingEndMs) {
                effectiveExam = {
                  ...exData,
                  end_time: new Date(latestClassDeadline).toISOString(),
                };
                setExam(effectiveExam);
              }
            }
          }
        }

        const winStatus = getExamWindowStatus(effectiveExam);
        if (winStatus.status === 'before' || winStatus.status === 'after') {
          setWindowLock(winStatus);
          setLoading(false);
          return;
        }

        const durationSeconds = (exData.duration || 45) * 60;
        const effectiveSeconds =
          winStatus.remainingSeconds !== null
            ? Math.min(durationSeconds, winStatus.remainingSeconds)
            : durationSeconds;
        setTimeLeft(effectiveSeconds);

        const { data: qData, error: qError } = await supabase
          .from('exam_questions')
          .select('question_id, question_bank(*)')
          .eq('exam_id', id)
          .order('question_order', { ascending: true });
        if (qError) throw qError;

        let finalQuestions = normalizeExamQuestions(exData, qData || []);
        if (exData.is_shuffle_questions && qData && qData.length > 0) {
          finalQuestions = shuffleArray(finalQuestions);
        }

        setQuestions(finalQuestions);
        setLoading(false);
      } catch {
        setLoading(false);
      }
    };
    loadData();
  }, [id, navigate]);

  // Chống chuyển tab 3 lần -> tự động nộp bài
  useEffect(() => {
    if (!isStarted) return;
    const handleCheating = () => {
      if (document.hidden) {
        setViolations((prev) => {
          const next = prev + 1;
          if (next >= 3) {
            submitExamInternal(true, '⚠️ Bạn đã rời khỏi tab phòng thi 3 lần. Hệ thống tự động nộp bài!');
          }
          return next;
        });
      }
    };
    document.addEventListener('visibilitychange', handleCheating);
    return () => document.removeEventListener('visibilitychange', handleCheating);
  }, [isStarted, submitExamInternal]);

  // Đếm ngược & TỰ ĐỘNG NỘP BÀI khi hết giờ (chặn nộp trễ)
  useEffect(() => {
    if (!isStarted) return;
    if (timeLeft <= 0) {
      submitExamInternal(true, '⏰ Đã hết thời gian làm bài! Hệ thống tự động thu bài và chấm điểm.');
      return;
    }
    const timer = setInterval(() => {
      setTimeLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeLeft, isStarted, submitExamInternal]);

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleSelect = (qIndex, option) => {
    setAnswers((prev) => ({ ...prev, [qIndex]: option }));
  };

  if (loading) {
    return <div className="p-10 text-center text-[#008B8B] font-bold animate-pulse">Đang tải dữ liệu phòng thi...</div>;
  }

  if (!exam) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F4FAFA] p-6">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl border border-[#AFEEEE]/70 text-center">
          <AlertTriangle className="mx-auto text-amber-500 mb-4" size={56} />
          <h2 className="text-xl font-black text-[#255456] mb-2">Không tìm thấy đề thi</h2>
          <p className="text-sm text-gray-500 mb-6">Mã đề không tồn tại hoặc máy chủ Supabase hiện chưa kết nối được.</p>
          <button
            onClick={() => navigate('/exams')}
            className="w-full rounded-xl bg-[#008B8B] hover:bg-[#006D5B] py-3.5 font-bold text-white shadow-md transition-colors"
          >
            ← Quay lại Kho Luyện Đề
          </button>
        </div>
      </div>
    );
  }

  // MÀN HÌNH KHÓA NẾU CHƯA ĐẾN GIỜ MỞ HOẶC ĐÃ QUÁ GIỜ ĐÓNG ĐỀ
  if (windowLock) {
    const isBefore = windowLock.status === 'before';
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F4FAFA] p-6">
        <div className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-2xl border border-[#AFEEEE] text-center space-y-4">
          <div className={`w-16 h-16 rounded-full mx-auto flex items-center justify-center ${isBefore ? 'bg-amber-50 text-amber-500' : 'bg-red-50 text-red-500'}`}>
            <Lock size={34} />
          </div>
          <h1 className="text-2xl font-black text-[#255456]">
            {isBefore ? 'Bài thi chưa đến giờ mở' : 'Đã hết hạn làm bài thi'}
          </h1>
          <p className="text-sm font-bold text-[#008B8B]">{exam.title}</p>
          <p className="text-sm text-gray-600 leading-relaxed">
            {isBefore
              ? 'Giáo viên đã thiết lập thời gian mở bài thi. Bạn vui lòng quay lại đúng thời gian quy định để làm bài.'
              : 'Bài thi đã đóng theo lịch của giáo viên. Học sinh vào trễ hoặc quá hạn sẽ không thể làm bài hoặc nộp bài.'}
          </p>

          <div className="bg-[#F4FAFA] border border-[#AFEEEE] rounded-2xl p-4 text-sm text-[#255456] space-y-1.5">
            {windowLock.startDate && (
              <p className="flex items-center justify-center gap-2">
                <Calendar size={15} className="text-[#008B8B]" /> Giờ mở đề: <strong>{formatVietnamDateTime(windowLock.startDate)}</strong>
              </p>
            )}
            {windowLock.endDate && (
              <p className="flex items-center justify-center gap-2 text-red-600">
                <Calendar size={15} /> Giờ đóng đề: <strong>{formatVietnamDateTime(windowLock.endDate)}</strong>
              </p>
            )}
          </div>

          <button
            onClick={() => navigate('/exams')}
            className="w-full rounded-xl bg-[#008B8B] hover:bg-[#006D5B] py-3.5 font-bold text-white shadow-md transition-colors"
          >
            ← Quay lại Trang Luyện Đề
          </button>
        </div>
      </div>
    );
  }

  if (!isStarted) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#F4FAFA] p-6">
        <div className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-2xl border border-[#AFEEEE]/80 text-center space-y-5">
          <AlertTriangle className="mx-auto text-amber-500" size={56} />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#008B8B]">Nội quy phòng thi Onl-Learning</p>
            <h1 className="text-2xl font-black text-[#255456] mt-1">{exam.title}</h1>
          </div>

          <div className="bg-[#F4FAFA] rounded-2xl p-4 border border-[#AFEEEE] text-left text-sm text-[#255456] space-y-2">
            <p>• <strong>Thời lượng làm bài:</strong> {exam.duration} phút ({questions.length} câu hỏi)</p>
            <p>• <strong>Chống gian lận:</strong> Rời khỏi tab thi quá 3 lần hệ thống sẽ tự động nộp bài.</p>
            <p>• <strong>Thu bài tự động:</strong> Khi đồng hồ về 00:00 hệ thống tự nộp bài ngay lập tức.</p>
            {exam.end_time && (
              <p className="text-red-600 font-bold">
                • ⏰ Hạn chót đóng đề: {formatVietnamDateTime(exam.end_time)}
              </p>
            )}
          </div>

          <button
            onClick={() => setIsStarted(true)}
            className="w-full rounded-2xl bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] py-4 text-lg font-black text-white shadow-xl shadow-[#48D1CC]/30 transition-all"
          >
            TÔI ĐÃ RÕ — BẮT ĐẦU LÀM BÀI
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] h-[100dvh] w-full flex-col bg-[#F4FAFA] relative">
      <header className="flex items-center justify-between bg-white px-4 md:px-8 py-3 shadow-sm border-b border-[#AFEEEE]/60 z-30 shrink-0 gap-3">
        <div className="truncate">
          <h2 className="text-base md:text-xl font-black text-[#255456] truncate">{exam?.title}</h2>
          {violations > 0 && (
            <p className="text-[11px] font-bold text-red-500">Cảnh báo chuyển tab: {violations}/3</p>
          )}
        </div>
        <div className="flex items-center space-x-3 md:space-x-5 shrink-0">
          <div className="text-base md:text-lg font-mono font-bold text-red-600 bg-red-50 px-3 py-1.5 rounded-xl border border-red-200 flex items-center gap-1.5">
            <Clock size={16} /> {formatTime(timeLeft)}
          </div>
          <button
            onClick={() => submitExamInternal(false)}
            className="rounded-xl bg-[#006D5B] hover:bg-[#255456] px-4 py-2 font-bold text-white shadow-lg transition-colors"
          >
            NỘP BÀI
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden relative">
        {exam?.pdf_url && !exam.pdf_url.toLowerCase().endsWith('.tex') && questions[0]?.question_id?.toString().startsWith('pdf-q-') ? (
          <>
            <div className="w-full md:w-[65%] h-full bg-gray-100 overflow-hidden relative border-r">
              <div className="h-full w-full custom-scrollbar">
                <Worker workerUrl="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.4.120/pdf.worker.min.js">
                  <Viewer fileUrl={exam.pdf_url} plugins={[defaultLayoutPluginInstance]} />
                </Worker>
              </div>
            </div>
            <div className={`fixed bottom-0 left-0 w-full bg-white z-40 transition-all shadow-[0_-15px_50px_rgba(0,0,0,0.2)] md:static md:w-[35%] md:h-full ${isMobileSheetOpen ? 'h-[75vh]' : 'h-14 md:h-full'}`}>
              <div className="md:hidden flex flex-col items-center py-3" onClick={() => setIsMobileSheetOpen(!isMobileSheetOpen)}>
                <div className="w-16 h-1.5 bg-[#5F9EA0]/40 rounded-full mb-2"></div>
                <div className="text-[10px] font-black text-[#008B8B] uppercase">{isMobileSheetOpen ? 'Thu gọn' : 'Chạm để chọn đáp án'}</div>
              </div>
              <div className="p-5 md:p-8 overflow-y-auto h-[calc(100%-56px)] md:h-full custom-scrollbar">
                {questions.map((q, index) => (
                  <div key={index} className="flex flex-col sm:flex-row gap-3 p-4 mb-4 rounded-2xl border border-[#AFEEEE]/60 bg-[#F4FAFA]/60">
                    <span className="font-black text-[#5F9EA0] text-sm shrink-0 uppercase">Câu {index + 1}</span>
                    <QuestionInput q={q} index={index} answers={answers} handleSelect={handleSelect} isFullMode={false} />
                  </div>
                ))}
              </div>
            </div>
            {isMobileSheetOpen && <div className="fixed inset-0 bg-black/40 z-30 md:hidden" onClick={() => setIsMobileSheetOpen(false)}></div>}
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 md:p-12 custom-scrollbar bg-white">
            <div className="max-w-4xl mx-auto space-y-10">
              {questions.map((q, index) => (
                <div key={index} className="bg-white rounded-3xl p-6 md:p-8 border border-[#AFEEEE]/60 hover:border-[#48D1CC] transition-all shadow-sm">
                  <div className="text-xl mb-6 leading-relaxed text-[#255456] font-medium flex flex-col md:block">
                    <span className="font-black text-[#008B8B] mr-2 mb-2 md:mb-0 block md:inline-block">Câu {index + 1}:</span>
                    <SafeLatex>{q?.question_bank?.content}</SafeLatex>
                  </div>
                  {q?.question_bank?.image_url && (
                    <div className="mb-6 flex justify-center">
                      <img src={q.question_bank.image_url} alt={`Hình câu ${index + 1}`} className="max-h-[500px] object-contain rounded-xl shadow-lg" />
                    </div>
                  )}
                  <div className="pt-5 border-t border-gray-50">
                    <QuestionInput q={q} index={index} answers={answers} handleSelect={handleSelect} isFullMode={true} />
                  </div>
                </div>
              ))}
              <div className="py-12 text-center">
                <button
                  onClick={() => submitExamInternal(false)}
                  className="bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] text-white px-12 py-4 rounded-2xl font-black text-lg shadow-xl shadow-[#48D1CC]/30 transition-all"
                >
                  NỘP BÀI VÀ XEM KẾT QUẢ
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
