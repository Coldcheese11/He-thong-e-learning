import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Users,
  GraduationCap,
  BellRing,
  Clock,
  Sparkles,
  LogIn,
  Lock,
  CheckCircle2,
  Eye,
  Play,
  CalendarClock,
  QrCode,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import { getExamWindowStatus, formatVietnamDateTime } from '../utils/examGrading';
import ClassQrModal from '../components/ClassQrModal';

export default function MyClasses() {
  const navigate = useNavigate();
  const [classCode, setClassCode] = useState('');
  const [myJoinedClasses, setMyJoinedClasses] = useState([]);
  const [myTeachingClasses, setMyTeachingClasses] = useState([]);
  const [assignedExams, setAssignedExams] = useState([]);
  const [attemptMap, setAttemptMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [qrClass, setQrClass] = useState(null);

  const userId = localStorage.getItem('user_id');
  const userRole = localStorage.getItem('user_role') || 'student';
  const isTeacherOrAdmin = userRole === 'teacher' || userRole === 'super_admin';

  const fetchClassData = useCallback(async () => {
    setLoading(true);
    const currentId = localStorage.getItem('user_id');
    const currentRole = localStorage.getItem('user_role') || 'student';

    if (!currentId) {
      setMyJoinedClasses([]);
      setMyTeachingClasses([]);
      setAssignedExams([]);
      setLoading(false);
      return;
    }

    try {
      // Nếu là Giáo viên / Admin -> tải luôn danh sách lớp mình đang giảng dạy
      if (currentRole === 'teacher' || currentRole === 'super_admin') {
        const { data: teachClasses } = await supabase
          .from('classes')
          .select('id, name, invite_code')
          .eq('teacher_id', currentId)
          .order('created_at', { ascending: false });
        setMyTeachingClasses(teachClasses || []);
      } else {
        setMyTeachingClasses([]);
      }

      // Danh sách lớp đã tham gia với tư cách học viên
      const { data: myClasses } = await supabase
        .from('class_members')
        .select('class_id, classes(id, name, invite_code)')
        .eq('student_id', currentId);

      if (myClasses && myClasses.length > 0) {
        setMyJoinedClasses(myClasses.map((c) => c.classes).filter(Boolean));
        const classIds = myClasses.map((c) => c.class_id);

        const [{ data: attemptedExams }, { data: assignments }] = await Promise.all([
          supabase
            .from('student_attempts')
            .select('id, exam_id, total_score')
            .eq('student_id', currentId)
            .order('end_time', { ascending: false }),
          supabase
            .from('exam_assignments')
            .select('*, exams(*, subjects(name)), classes(name)')
            .in('class_id', classIds)
            .order('assigned_at', { ascending: false }),
        ]);

        const map = {};
        for (const a of attemptedExams || []) {
          if (a.exam_id && !map[a.exam_id]) map[a.exam_id] = a;
        }
        setAttemptMap(map);
        setAssignedExams(assignments || []);
      } else {
        setMyJoinedClasses([]);
        setAssignedExams([]);
      }
    } catch (err) {
      console.error('Lỗi tải lớp học:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClassData();
    window.addEventListener('onl-auth-updated', fetchClassData);
    return () => window.removeEventListener('onl-auth-updated', fetchClassData);
  }, [fetchClassData]);

  const handleJoinClass = async (e) => {
    e.preventDefault();
    const currentId = localStorage.getItem('user_id');
    if (!classCode.trim()) return alert('Vui lòng nhập mã lớp (6 ký tự)!');
    if (!currentId) {
      if (window.confirm('Bạn cần đăng nhập tài khoản Học Sinh để tham gia lớp học. Đi tới trang Đăng nhập ngay?')) {
        navigate('/auth');
      }
      return;
    }

    try {
      const { data: classData, error: classError } = await supabase
        .from('classes')
        .select('id, name')
        .eq('invite_code', classCode.trim().toUpperCase())
        .single();
      if (classError || !classData) throw new Error('Mã lớp không tồn tại!');

      const { error: joinError } = await supabase
        .from('class_members')
        .insert([{ class_id: classData.id, student_id: currentId }]);

      if (joinError) {
        if (joinError.code === '23505') throw new Error('Bạn đã ở trong lớp này rồi!');
        throw joinError;
      }

      alert(`🎉 Chúc mừng! Bạn đã tham gia lớp: ${classData.name}`);
      setClassCode('');
      fetchClassData();
    } catch (error) {
      alert('❌ ' + error.message);
    }
  };

  return (
    <div className="max-w-[1400px] mx-auto px-4 lg:px-6 py-8 space-y-10">
      {/* HEADER LỚP HỌC */}
      <section className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#20B2AA] rounded-3xl p-8 md:p-10 text-white shadow-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 bg-white/15 text-[#7FFFD4] text-xs font-bold px-3 py-1 rounded-full">
            <Sparkles size={13} /> Không gian học tập theo lớp
          </span>
          <h1 className="text-3xl font-black">Lớp Học & Bài Tập Được Giao</h1>
          <p className="text-[#AFEEEE] text-sm md:text-base">
            Tham gia đúng lớp học của bạn bằng mã mời 6 ký tự để vào thư mục riêng đọc bài, xem thông báo, tải tài liệu/link và làm bài thi được giao.
          </p>
        </div>

        {isTeacherOrAdmin ? (
          <Link
            to="/admin/classes"
            className="bg-[#7FFFD4] hover:bg-[#40E0D0] text-[#255456] px-6 py-3 rounded-xl font-black text-sm shadow-md whitespace-nowrap transition-colors"
          >
            + Tạo / Quản Lý Lớp (Giáo Viên)
          </Link>
        ) : !userId ? (
          <Link
            to="/auth"
            className="bg-[#7FFFD4] hover:bg-white text-[#255456] px-6 py-3 rounded-xl font-black text-sm shadow-md whitespace-nowrap inline-flex items-center gap-2 transition-colors"
          >
            <LogIn size={16} /> Đăng nhập để vào lớp
          </Link>
        ) : null}
      </section>

      {/* NẾU CHƯA ĐĂNG NHẬP -> HIỂN THỊ GỢI Ý RÕ RÀNG */}
      {!userId && (
        <div className="bg-white rounded-3xl border border-[#AFEEEE] p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
          <div className="space-y-1.5">
            <h2 className="text-xl font-black text-[#255456]">
              Đăng nhập tài khoản để tham gia Lớp Học & nhận bài tập
            </h2>
            <p className="text-sm text-gray-500">
              Hệ thống cần biết tài khoản Học Sinh hoặc Giáo Viên của bạn để lưu danh sách lớp, bài nộp và điểm bài tập được giao.
            </p>
          </div>
          <Link
            to="/auth"
            className="bg-[#008B8B] hover:bg-[#006D5B] text-white px-6 py-3 rounded-xl font-bold text-sm shadow-md inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <LogIn size={17} /> Đăng nhập / Đăng ký ngay
          </Link>
        </div>
      )}

      {/* LỚP ĐANG GIẢNG DẠY (DÀNH CHO GIÁO VIÊN) */}
      {myTeachingClasses.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-2xl font-black text-[#255456] flex items-center gap-2">
              <GraduationCap className="text-[#008B8B]" /> Lớp tôi đang giảng dạy ({myTeachingClasses.length})
            </h2>
            <Link to="/admin/classes" className="text-sm font-bold text-[#008B8B] hover:underline">
              Quản lý sĩ số & tạo lớp →
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {myTeachingClasses.map((cls) => (
              <div
                key={cls.id}
                onClick={() => navigate(`/classroom/${cls.id}`)}
                className="bg-gradient-to-br from-[#255456] to-[#008B8B] p-6 rounded-3xl shadow-lg text-white cursor-pointer hover:scale-[1.02] transition-transform relative overflow-hidden group"
              >
                <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-125 transition-transform">
                  <GraduationCap size={120} />
                </div>
                <span className="inline-block bg-[#7FFFD4] text-[#255456] text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full mb-2">
                  Giáo viên phụ trách
                </span>
                <h3 className="text-2xl font-black mb-1 relative z-10">{cls.name}</h3>
                <p className="text-[#AFEEEE] font-medium relative z-10">Mã mời: {cls.invite_code}</p>
                <div className="mt-5 flex flex-wrap items-center gap-2 relative z-10">
                  <span className="inline-flex bg-white/20 px-4 py-2 rounded-xl backdrop-blur-sm font-bold text-sm">
                    Mở Bảng Tin & Giao Bài ➔
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setQrClass(cls);
                    }}
                    className="inline-flex items-center gap-1.5 bg-[#7FFFD4] hover:bg-white text-[#255456] px-3.5 py-2 rounded-xl font-black text-xs shadow-sm transition-colors"
                    title="Tạo mã QR mời học sinh vào lớp này"
                  >
                    <QrCode size={15} /> Tạo Mã QR
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* DANH SÁCH LỚP ĐÃ THAM GIA */}
      <section className="space-y-5">
        <h2 className="text-2xl font-black text-[#255456] flex items-center gap-2">
          <Users className="text-[#008B8B]" /> Danh sách lớp đã tham gia
        </h2>

        {loading ? (
          <div className="text-center py-12 text-[#008B8B] font-bold">Đang tải danh sách lớp...</div>
        ) : myJoinedClasses.length === 0 ? (
          <div className="bg-white p-10 rounded-3xl border border-dashed border-[#5F9EA0]/50 text-center text-gray-500">
            Bạn chưa tham gia lớp học nào. Hãy nhập mã mời 6 ký tự từ giáo viên ở khung bên dưới để vào lớp ngay!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {myJoinedClasses.map((cls) => (
              <div
                key={cls.id}
                onClick={() => navigate(`/classroom/${cls.id}`)}
                className="bg-gradient-to-br from-[#007575] to-[#367588] p-6 rounded-3xl shadow-lg text-white cursor-pointer hover:scale-[1.02] transition-transform relative overflow-hidden group"
              >
                <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-125 transition-transform">
                  <GraduationCap size={120} />
                </div>
                <h3 className="text-2xl font-black mb-2 relative z-10">{cls.name}</h3>
                <p className="text-[#AFEEEE] font-medium relative z-10">Mã lớp: {cls.invite_code}</p>
                <div className="mt-6 inline-flex bg-white/20 px-4 py-2 rounded-xl backdrop-blur-sm relative z-10 font-bold text-sm">
                  Vào thư mục & bảng tin lớp ➔
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* BÀI TẬP ĐƯỢC GIAO + WIDGET NHẬP MÃ LỚP */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 space-y-4">
          <h2 className="text-2xl font-black text-[#255456] flex items-center gap-2">
            <BellRing className="text-[#20B2AA]" /> Bài tập trắc nghiệm từ Lớp của tôi
          </h2>

          {assignedExams.length === 0 ? (
            <div className="bg-white p-12 rounded-3xl border border-[#AFEEEE]/70 shadow-sm text-center text-gray-500">
              <GraduationCap className="mx-auto text-[#5F9EA0]/60 mb-3" size={48} />
              <p>Hiện chưa có bài tập trắc nghiệm nào được giao từ lớp học.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {assignedExams.map((assign) => {
                const attempt = attemptMap[assign.exam_id];
                const examWin = getExamWindowStatus(assign.exams);
                const deadlineExpired =
                  Boolean(assign.deadline) && new Date(assign.deadline).getTime() < Date.now();
                const isExpired = deadlineExpired || examWin.status === 'after';
                const isNotOpenYet = !attempt && examWin.status === 'before';
                const isNew =
                  !attempt && !isExpired && Date.now() - new Date(assign.assigned_at).getTime() < 86400000;

                return (
                  <div
                    key={assign.id}
                    className={`relative bg-white p-5 rounded-2xl border-l-4 border-y border-r shadow-sm transition-all flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 ${
                      attempt
                        ? 'border-l-[#006D5B] border-[#AFEEEE]/80'
                        : isExpired
                        ? 'border-l-red-400 border-red-100 opacity-85'
                        : 'border-l-[#00CED1] border-[#AFEEEE]/80 hover:shadow-md'
                    }`}
                  >
                    {isNew && (
                      <span className="absolute -top-3 -left-3 bg-red-500 text-white text-[10px] font-black px-3 py-1 rounded-xl shadow-md border-2 border-white">
                        MỚI
                      </span>
                    )}
                    <div className="space-y-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="bg-[#AFEEEE]/50 text-[#007575] text-xs font-bold px-2.5 py-0.5 rounded">
                          Lớp: {assign.classes?.name}
                        </span>
                        <span className="text-xs text-gray-400 flex items-center gap-1">
                          <Clock size={12} /> Giao: {formatVietnamDateTime(assign.assigned_at)}
                        </span>
                        {attempt && (
                          <span className="inline-flex items-center gap-1 text-xs font-black text-[#006D5B] bg-[#7FFFD4]/35 px-2.5 py-0.5 rounded-full">
                            <CheckCircle2 size={12} /> Đã nộp: {attempt.total_score} điểm
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-[#255456] text-lg">
                        {assign.exams?.title || 'Đề thi đã bị xóa'}
                      </h3>
                      <p className="text-sm text-gray-500">
                        {assign.exams?.duration} phút • {assign.exams?.total_questions} câu • Môn:{' '}
                        {assign.exams?.subjects?.name || 'Chung'}
                      </p>
                      {(assign.deadline || assign.exams?.start_time || assign.exams?.end_time) && (
                        <div className="flex flex-wrap gap-3 text-xs font-semibold pt-1">
                          {assign.exams?.start_time && (
                            <span className="text-amber-700 inline-flex items-center gap-1">
                              <CalendarClock size={13} /> Mở: {formatVietnamDateTime(assign.exams.start_time)}
                            </span>
                          )}
                          {(assign.deadline || assign.exams?.end_time) && (
                            <span
                              className={`inline-flex items-center gap-1 ${
                                isExpired ? 'text-red-600 font-bold' : 'text-[#008B8B]'
                              }`}
                            >
                              <Clock size={13} /> Hạn chót:{' '}
                              {formatVietnamDateTime(assign.deadline || assign.exams?.end_time)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {attempt ? (
                      <button
                        onClick={() => navigate(`/result?attemptId=${attempt.id}`)}
                        className="bg-[#7FFFD4]/35 text-[#006D5B] border border-[#20B2AA]/50 px-5 py-3 rounded-xl font-bold hover:bg-[#006D5B] hover:text-white transition-colors w-full sm:w-auto inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Eye size={16} /> Xem lỗi sai
                      </button>
                    ) : isExpired ? (
                      <button
                        disabled
                        className="bg-red-50 text-red-600 border border-red-200 px-5 py-3 rounded-xl font-bold w-full sm:w-auto inline-flex items-center justify-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                      >
                        <Lock size={15} /> Đã hết hạn
                      </button>
                    ) : isNotOpenYet ? (
                      <button
                        disabled
                        className="bg-amber-50 text-amber-700 border border-amber-200 px-5 py-3 rounded-xl font-bold w-full sm:w-auto inline-flex items-center justify-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                      >
                        <Lock size={15} /> Chưa đến giờ
                      </button>
                    ) : (
                      <button
                        onClick={() => navigate(`/quiz/${assign.exam_id}`)}
                        className="bg-[#008B8B] text-white px-6 py-3 rounded-xl font-bold hover:bg-[#006D5B] transition-colors w-full sm:w-auto inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Play size={15} fill="currentColor" /> Làm bài
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-1">
          <div className="bg-white p-6 rounded-3xl border border-[#48D1CC]/60 shadow-sm sticky top-24">
            <div className="w-12 h-12 bg-[#AFEEEE]/50 text-[#008B8B] rounded-full flex items-center justify-center mb-4">
              <Users size={24} />
            </div>
            <h3 className="font-black text-[#255456] text-xl mb-2">Tham gia lớp học mới</h3>
            <p className="text-sm text-gray-500 mb-6">
              Nhập mã mời từ giáo viên (6 ký tự) để tự động kết nối lớp và nhận bài tập.
            </p>
            <form onSubmit={handleJoinClass} className="space-y-3">
              <input
                type="text"
                placeholder="NHẬP MÃ LỚP..."
                value={classCode}
                onChange={(e) => setClassCode(e.target.value.toUpperCase())}
                maxLength={6}
                className="w-full px-4 py-3 bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none font-bold uppercase text-center tracking-widest text-lg text-[#255456]"
              />
              <button
                type="submit"
                className="w-full bg-[#008B8B] text-white px-6 py-3 rounded-xl font-bold hover:bg-[#006D5B] shadow-sm transition-all"
              >
                Vào Lớp Ngay
              </button>
            </form>
          </div>
        </section>
      </div>

      {qrClass && <ClassQrModal classInfo={qrClass} onClose={() => setQrClass(null)} />}
    </div>
  );
}
