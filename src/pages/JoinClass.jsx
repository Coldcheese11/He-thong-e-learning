import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { QrCode, Loader2, AlertCircle, Home, Users, LogIn } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { createNotification } from '../utils/notifications';

export default function JoinClass() {
  const { inviteCode } = useParams();
  const navigate = useNavigate();

  const [status, setStatus] = useState('checking'); // 'checking' | 'joining' | 'error'
  const [classInfo, setClassInfo] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;

    const processJoin = async () => {
      const cleanCode = decodeURIComponent(inviteCode || '').trim().toUpperCase();
      if (!cleanCode) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg('Đường dẫn mã QR không chứa mã mời lớp học hợp lệ.');
        }
        return;
      }

      try {
        const { data: cls, error } = await supabase
          .from('classes')
          .select('id, name, invite_code, teacher_id, users(full_name)')
          .eq('invite_code', cleanCode)
          .maybeSingle();

        if (cancelled) return;

        if (error || !cls) {
          setStatus('error');
          setErrorMsg(`Không tìm thấy lớp học với mã mời "${cleanCode}". Lớp có thể đã bị xóa hoặc mã không đúng.`);
          return;
        }

        setClassInfo(cls);

        const userId = localStorage.getItem('user_id');
        const userRole = localStorage.getItem('user_role') || 'student';
        const userName = localStorage.getItem('user_name') || 'Học sinh mới';

        // Chưa đăng nhập -> lưu mã lớp vào session và chuyển thẳng sang trang Đăng nhập / Đăng ký
        if (!userId) {
          try {
            sessionStorage.setItem('pending_join_class_code', cls.invite_code);
          } catch {
            // ignore storage errors
          }
          navigate(`/auth?join=${encodeURIComponent(cls.invite_code)}`, { replace: true });
          return;
        }

        // Đã đăng nhập -> nếu là Giáo viên / SuperAdmin thì vào thẳng phòng lớp
        setStatus('joining');
        if (userRole === 'teacher' || userRole === 'super_admin') {
          try {
            sessionStorage.removeItem('pending_join_class_code');
          } catch {
            // ignore
          }
          navigate(`/classroom/${cls.id}`, { replace: true });
          return;
        }

        // Đã đăng nhập bằng tài khoản Học sinh -> tự động ghi danh vào class_members rồi vào lớp
        const { data: existingMember } = await supabase
          .from('class_members')
          .select('id')
          .eq('class_id', cls.id)
          .eq('student_id', userId)
          .maybeSingle();

        if (!existingMember) {
          const { error: joinError } = await supabase
            .from('class_members')
            .insert([{ class_id: cls.id, student_id: userId }]);

          if (joinError && joinError.code !== '23505') {
            if (!cancelled) {
              setStatus('error');
              setErrorMsg('Không thể tự động ghi danh vào lớp học: ' + joinError.message);
            }
            return;
          }

          if (!joinError && cls.teacher_id) {
            createNotification({
              recipientId: cls.teacher_id,
              actorId: userId,
              actorName: userName,
              type: 'class_join',
              title: `${userName} vừa vào lớp ${cls.name} qua mã QR`,
              message: `Học sinh đã quét mã QR (mã mời ${cls.invite_code}) để tham gia lớp học.`,
              link: `/classroom/${cls.id}`,
            });
          }
        }

        try {
          sessionStorage.removeItem('pending_join_class_code');
        } catch {
          // ignore
        }

        if (!cancelled) {
          navigate(`/classroom/${cls.id}`, { replace: true });
        }
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg('Lỗi kết nối máy chủ khi kiểm tra mã lớp: ' + (err?.message || 'Vui lòng thử lại.'));
        }
      }
    };

    processJoin();
    return () => {
      cancelled = true;
    };
  }, [inviteCode, navigate]);

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-[#AFEEEE] overflow-hidden">
        <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#20B2AA] p-6 text-white text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center mb-3">
            {status === 'error' ? (
              <AlertCircle size={28} className="text-[#7FFFD4]" />
            ) : (
              <QrCode size={28} className="text-[#7FFFD4]" />
            )}
          </div>
          <h1 className="text-xl font-black">
            {status === 'error' ? 'Không thể vào lớp học' : 'Đang xác thực mã QR lớp học'}
          </h1>
          {classInfo && (
            <p className="text-xs text-[#AFEEEE] mt-1">
              Lớp: <strong className="text-white">{classInfo.name}</strong> • Mã:{' '}
              <span className="font-mono font-bold text-[#7FFFD4]">{classInfo.invite_code}</span>
            </p>
          )}
        </div>

        <div className="p-7 text-center space-y-5">
          {status !== 'error' ? (
            <div className="py-4 space-y-3">
              <Loader2 size={36} className="mx-auto text-[#008B8B] animate-spin" />
              <p className="text-sm font-bold text-[#255456]">
                {status === 'joining'
                  ? 'Đang tự động ghi danh và mở không gian lớp học...'
                  : 'Đang kiểm tra thông tin lớp học & tài khoản của bạn...'}
              </p>
              <p className="text-xs text-gray-500">Vui lòng đợi trong giây lát.</p>
            </div>
          ) : (
            <>
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 text-sm font-medium">
                {errorMsg}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
                <Link
                  to="/my-classes"
                  className="inline-flex items-center justify-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-5 py-2.5 rounded-xl font-bold text-sm transition-colors"
                >
                  <Users size={16} /> Nhập mã lớp thủ công
                </Link>
                <Link
                  to="/auth"
                  className="inline-flex items-center justify-center gap-2 bg-[#F4FAFA] hover:bg-[#AFEEEE]/40 text-[#007575] border border-[#AFEEEE] px-5 py-2.5 rounded-xl font-bold text-sm transition-colors"
                >
                  <LogIn size={16} /> Đăng nhập
                </Link>
              </div>

              <div className="pt-1">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5F9EA0] hover:text-[#008B8B]"
                >
                  <Home size={14} /> Quay về Trang chủ
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
