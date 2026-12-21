import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  LogIn,
  UserPlus,
  Mail,
  Lock,
  User,
  Phone,
  GraduationCap,
  BookOpen,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  QrCode,
  X,
  ArrowRight,
} from 'lucide-react';
import { supabase } from '../supabaseClient';
import BrandLogo from '../components/BrandLogo';
import { createNotification } from '../utils/notifications';

export default function Auth() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlJoinCode = (searchParams.get('join') || '').trim().toUpperCase();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [role, setRole] = useState('student'); // 'student' | 'teacher'

  const [joinCode, setJoinCode] = useState(() => {
    if (urlJoinCode) return urlJoinCode;
    try {
      return (sessionStorage.getItem('pending_join_class_code') || '').trim().toUpperCase();
    } catch {
      return '';
    }
  });
  const [pendingClass, setPendingClass] = useState(null);
  const [joinLookupError, setJoinLookupError] = useState('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const currentLoggedInId = localStorage.getItem('user_id');
  const currentLoggedInName = localStorage.getItem('user_name') || 'Thành viên';

  // Đồng bộ & tra cứu thông tin lớp học khi đi từ link / mã QR mời vào lớp (?join=CODE)
  useEffect(() => {
    const activeCode = urlJoinCode || joinCode;
    if (!activeCode) return undefined;
    let cancelled = false;

    (async () => {
      try {
        try {
          sessionStorage.setItem('pending_join_class_code', activeCode);
        } catch {
          // ignore
        }
        const { data, error } = await supabase
          .from('classes')
          .select('id, name, invite_code, teacher_id, users(full_name)')
          .eq('invite_code', activeCode)
          .maybeSingle();

        if (cancelled) return;
        if (urlJoinCode && urlJoinCode !== joinCode) {
          setJoinCode(urlJoinCode);
        }
        if (error || !data) {
          setPendingClass(null);
          setJoinLookupError(`Không tìm thấy lớp học với mã mời "${activeCode}".`);
        } else {
          setPendingClass(data);
          setJoinLookupError('');
        }
      } catch {
        if (!cancelled) {
          setPendingClass(null);
          setJoinLookupError('Không thể kiểm tra mã lớp lúc này.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [urlJoinCode, joinCode]);

  const handleDismissPendingJoin = () => {
    try {
      sessionStorage.removeItem('pending_join_class_code');
    } catch {
      // ignore
    }
    setJoinCode('');
    setPendingClass(null);
    setJoinLookupError('');
    if (searchParams.has('join')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('join');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const enrollAndRedirectToClass = async (userObj, targetClass) => {
    try {
      sessionStorage.removeItem('pending_join_class_code');
    } catch {
      // ignore
    }
    const userRole = userObj.role || 'student';
    if (userRole === 'student') {
      const { data: existingMember } = await supabase
        .from('class_members')
        .select('id')
        .eq('class_id', targetClass.id)
        .eq('student_id', userObj.id)
        .maybeSingle();

      if (!existingMember) {
        const { error: joinErr } = await supabase
          .from('class_members')
          .insert([{ class_id: targetClass.id, student_id: userObj.id }]);

        if (!joinErr && targetClass.teacher_id) {
          createNotification({
            recipientId: targetClass.teacher_id,
            actorId: userObj.id,
            actorName: userObj.full_name || 'Học sinh mới',
            type: 'class_join',
            title: `${userObj.full_name || 'Học sinh mới'} vừa vào lớp ${targetClass.name} qua mã QR`,
            message: `Học sinh đã đăng nhập từ mã QR (mã mời ${targetClass.invite_code}) và tham gia lớp học.`,
            link: `/classroom/${targetClass.id}`,
          });
        }
      }
    }
    navigate(`/classroom/${targetClass.id}`, { replace: true });
  };

  const saveSessionAndRedirect = async (userObj) => {
    localStorage.setItem('user_id', String(userObj.id));
    localStorage.setItem('user_name', userObj.full_name || 'Thành viên Onl-Learning');
    localStorage.setItem('user_email', userObj.email || '');
    localStorage.setItem('user_role', userObj.role || 'student');
    window.dispatchEvent(new Event('onl-auth-updated'));

    // Nếu người dùng vào trang Đăng nhập từ mã QR / link mời lớp học -> tự động vào thẳng lớp!
    let targetClass = pendingClass;
    const activeCode = urlJoinCode || joinCode;
    if (!targetClass && activeCode) {
      const { data } = await supabase
        .from('classes')
        .select('id, name, invite_code, teacher_id')
        .eq('invite_code', activeCode)
        .maybeSingle();
      if (data) targetClass = data;
    }

    if (targetClass?.id) {
      await enrollAndRedirectToClass(userObj, targetClass);
      return;
    }

    if (userObj.role === 'super_admin') {
      navigate('/super-admin');
    } else if (userObj.role === 'teacher') {
      navigate('/admin');
    } else {
      navigate('/exams');
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const identifier = email.trim().toLowerCase();
    if (!identifier || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ Email (hoặc SĐT) và Mật khẩu.');
      return;
    }

    setLoading(true);
    try {
      const { data: byEmail } = await supabase
        .from('users')
        .select('*')
        .ilike('email', identifier)
        .limit(1)
        .maybeSingle();

      let foundUser = byEmail;
      if (!foundUser) {
        const { data: byPhone } = await supabase
          .from('users')
          .select('*')
          .eq('phone_number', email.trim())
          .limit(1)
          .maybeSingle();
        foundUser = byPhone;
      }

      if (!foundUser) {
        setErrorMsg('Không tìm thấy tài khoản với Email / Số điện thoại này. Bạn hãy chuyển sang tab Đăng ký nhé!');
        setLoading(false);
        return;
      }

      // Kiểm tra mật khẩu nếu tài khoản có lưu password_hash
      if (foundUser.password_hash && foundUser.password_hash !== password) {
        setErrorMsg('Mật khẩu không chính xác. Vui lòng kiểm tra lại!');
        setLoading(false);
        return;
      }

      setSuccessMsg(
        pendingClass
          ? `Chào mừng ${foundUser.full_name}! Đang đưa bạn vào lớp ${pendingClass.name}...`
          : `Chào mừng ${foundUser.full_name} quay trở lại!`
      );
      await saveSessionAndRedirect(foundUser);
    } catch (err) {
      setErrorMsg('Lỗi kết nối khi đăng nhập: ' + (err.message || 'Vui lòng thử lại.'));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();

    if (!cleanName || !cleanEmail || !password) {
      setErrorMsg('Vui lòng điền Họ tên, Email và Mật khẩu.');
      return;
    }
    if (password.length < 4) {
      setErrorMsg('Mật khẩu cần ít nhất 4 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    try {
      const { data: existing } = await supabase
        .from('users')
        .select('id')
        .ilike('email', cleanEmail)
        .limit(1)
        .maybeSingle();

      if (existing) {
        setErrorMsg('Email này đã được đăng ký! Vui lòng chuyển sang tab Đăng nhập.');
        setLoading(false);
        return;
      }

      const payload = {
        full_name: cleanName,
        email: cleanEmail,
        phone_number: cleanPhone || null,
        role,
        password_hash: password,
      };

      let { data: inserted, error } = await supabase
        .from('users')
        .insert([payload])
        .select()
        .single();

      // Fallback nếu chưa chạy migration thêm cột password_hash
      if (error && error.message?.toLowerCase().includes('password_hash')) {
        const fallbackPayload = {
          full_name: cleanName,
          email: cleanEmail,
          phone_number: cleanPhone || null,
          role,
        };
        const retry = await supabase.from('users').insert([fallbackPayload]).select().single();
        inserted = retry.data;
        error = retry.error;
      }

      if (error) throw error;

      setSuccessMsg(
        pendingClass
          ? `Đăng ký thành công! Đang đưa bạn vào lớp ${pendingClass.name}...`
          : 'Đăng ký tài khoản thành công! Đang chuyển vào hệ thống...'
      );
      await saveSessionAndRedirect(inserted);
    } catch (err) {
      setErrorMsg('Không thể đăng ký tài khoản: ' + (err.message || 'Lỗi máy chủ Supabase.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-xl border border-[#AFEEEE] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* CỘT TRÁI: GIỚI THIỆU THƯƠNG HIỆU */}
        <div className="lg:col-span-5 relative bg-gradient-to-br from-[#255456] via-[#007575] to-[#008B8B] text-white p-8 md:p-10 flex flex-col justify-between">
          <img
            src="/images/hero-home-bg.jpg"
            alt="Onl-Learning"
            className="absolute inset-0 w-full h-full object-cover opacity-20"
          />
          <div className="relative z-10 space-y-6">
            <Link to="/" className="inline-block">
              <BrandLogo variant="light" subtitle="Học & Thi Trực Tuyến" />
            </Link>

            <div className="space-y-3 pt-4">
              <h1 className="text-2xl md:text-3xl font-black leading-tight">
                {mode === 'login'
                  ? 'Đăng nhập để đồng bộ lịch sử thi & bài giảng'
                  : 'Tạo tài khoản Học Sinh hoặc Giáo Viên miễn phí'}
              </h1>
              <p className="text-sm text-[#AFEEEE] leading-relaxed">
                Tài khoản giúp tự động lưu toàn bộ điểm số, lịch sử lỗi sai theo từng môn học, nộp bài tập lớp và tham gia bình luận trên Cộng đồng đa thiết bị.
              </p>
            </div>

            <div className="space-y-2.5 text-xs text-[#AFEEEE] pt-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#7FFFD4] shrink-0" />
                <span>Lưu lịch sử làm bài & chỉ rõ từng câu sai theo từng môn</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#7FFFD4] shrink-0" />
                <span>Học trực tiếp video, ảnh, link & file tài liệu của giáo viên</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-[#7FFFD4] shrink-0" />
                <span>Giáo viên quản lý khóa học, lịch giờ mở/đóng đề thi chặt chẽ</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 pt-8">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xs font-bold text-[#7FFFD4] hover:text-white transition-colors"
            >
              <ArrowLeft size={15} /> Tiếp tục xem trang chủ tự do không cần đăng nhập
            </Link>
          </div>
        </div>

        {/* CỘT PHẢI: BIỂU MẪU ĐĂNG NHẬP / ĐĂNG KÝ */}
        <div className="lg:col-span-7 p-7 md:p-10 space-y-6">
          {/* BANNER MỜI VÀO LỚP TỪ MÃ QR */}
          {pendingClass && (
            <div className="bg-gradient-to-r from-[#E8F8F8] to-[#7FFFD4]/25 border-2 border-[#20B2AA] rounded-2xl p-4 space-y-2.5 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-[#008B8B] text-white shrink-0">
                    <QrCode size={20} />
                  </div>
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-wider text-[#007575]">
                      Lời mời tham gia lớp học qua mã QR
                    </div>
                    <div className="text-base font-black text-[#255456] mt-0.5">
                      Lớp: {pendingClass.name}{' '}
                      <span className="ml-1 font-mono text-xs bg-white border border-[#48D1CC] text-[#006D5B] px-2 py-0.5 rounded-lg">
                        {pendingClass.invite_code}
                      </span>
                    </div>
                    <p className="text-xs text-[#367588] mt-1">
                      {pendingClass.users?.full_name ? `GV: ${pendingClass.users.full_name} • ` : ''}
                      Đăng nhập hoặc Đăng ký tài khoản Học Sinh bên dưới để tự động vào thẳng lớp học ngay!
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDismissPendingJoin}
                  className="p-1 text-[#367588] hover:text-red-600 rounded-lg transition-colors shrink-0"
                  title="Hủy vào lớp này"
                >
                  <X size={16} />
                </button>
              </div>

              {currentLoggedInId && (
                <button
                  type="button"
                  onClick={() => navigate(`/join/${encodeURIComponent(pendingClass.invite_code)}`)}
                  className="w-full inline-flex items-center justify-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white font-bold text-xs py-2.5 px-4 rounded-xl transition-colors"
                >
                  <span>Vào thẳng lớp ngay bằng tài khoản đang đăng nhập ({currentLoggedInName})</span>
                  <ArrowRight size={15} />
                </button>
              )}
            </div>
          )}

          {!pendingClass && joinLookupError && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0 text-amber-600" />
                <span>{joinLookupError}</span>
              </div>
              <button
                type="button"
                onClick={handleDismissPendingJoin}
                className="text-amber-700 hover:text-amber-950 font-black"
              >
                <X size={15} />
              </button>
            </div>
          )}

          {/* Chuyển đổi tab Đăng nhập / Đăng ký */}
          <div className="grid grid-cols-2 bg-[#F4FAFA] p-1.5 rounded-2xl border border-[#AFEEEE]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`py-2.5 rounded-xl text-sm font-black flex items-center justify-center gap-2 transition-all ${
                mode === 'login'
                  ? 'bg-[#008B8B] text-white shadow-sm'
                  : 'text-[#367588] hover:text-[#255456]'
              }`}
            >
              <LogIn size={16} /> Đăng Nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`py-2.5 rounded-xl text-sm font-black flex items-center justify-center gap-2 transition-all ${
                mode === 'register'
                  ? 'bg-[#008B8B] text-white shadow-sm'
                  : 'text-[#367588] hover:text-[#255456]'
              }`}
            >
              <UserPlus size={16} /> Đăng Ký Mới
            </button>
          </div>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium flex items-start gap-2">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="bg-[#7FFFD4]/25 border border-[#20B2AA] text-[#006D5B] px-4 py-3 rounded-xl text-sm font-bold flex items-center gap-2">
              <CheckCircle2 size={18} /> {successMsg}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1.5">
                  Email hoặc Số điện thoại *
                </label>
                <div className="relative">
                  <Mail size={18} className="absolute left-3.5 top-3.5 text-[#5F9EA0]" />
                  <input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="VD: hocsinh@gmail.com hoặc 0912345678"
                    className="w-full pl-11 pr-4 py-3 border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1.5">
                  Mật khẩu *
                </label>
                <div className="relative">
                  <Lock size={18} className="absolute left-3.5 top-3.5 text-[#5F9EA0]" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu của bạn..."
                    className="w-full pl-11 pr-4 py-3 border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] text-white font-black py-3.5 rounded-xl shadow-md disabled:opacity-50 transition-all text-base mt-2"
              >
                {loading
                  ? 'Đang kiểm tra...'
                  : pendingClass
                  ? 'ĐĂNG NHẬP & VÀO LỚP NGAY'
                  : 'ĐĂNG NHẬP NGAY'}
              </button>

              <p className="text-center text-xs text-gray-500 pt-2">
                Chưa có tài khoản?{' '}
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="text-[#008B8B] font-bold hover:underline"
                >
                  Đăng ký miễn phí ngay
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-4">
              {/* Chọn vai trò Học Sinh / Giáo Viên */}
              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1.5">
                  Bạn đăng ký với vai trò nào?
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole('student')}
                    className={`p-3 rounded-xl border-2 text-left flex items-center gap-3 transition-all ${
                      role === 'student'
                        ? 'border-[#008B8B] bg-[#AFEEEE]/35 text-[#255456]'
                        : 'border-gray-200 hover:border-[#AFEEEE] text-gray-600'
                    }`}
                  >
                    <div className="p-2 rounded-lg bg-[#008B8B] text-white">
                      <GraduationCap size={18} />
                    </div>
                    <div>
                      <div className="font-black text-sm">Học Sinh</div>
                      <div className="text-[11px] text-gray-500">Học, thi & xem lỗi sai</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole('teacher')}
                    className={`p-3 rounded-xl border-2 text-left flex items-center gap-3 transition-all ${
                      role === 'teacher'
                        ? 'border-[#008B8B] bg-[#AFEEEE]/35 text-[#255456]'
                        : 'border-gray-200 hover:border-[#AFEEEE] text-gray-600'
                    }`}
                  >
                    <div className="p-2 rounded-lg bg-[#367588] text-white">
                      <BookOpen size={18} />
                    </div>
                    <div>
                      <div className="font-black text-sm">Giáo Viên</div>
                      <div className="text-[11px] text-gray-500">Đăng bài giảng & đề thi</div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                    Họ và tên *
                  </label>
                  <div className="relative">
                    <User size={16} className="absolute left-3.5 top-3 text-[#5F9EA0]" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      className="w-full pl-10 pr-3 py-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                    Số điện thoại (Tùy chọn)
                  </label>
                  <div className="relative">
                    <Phone size={16} className="absolute left-3.5 top-3 text-[#5F9EA0]" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0912345678"
                      className="w-full pl-10 pr-3 py-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                  Email đăng nhập *
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-3 text-[#5F9EA0]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email.cua.ban@gmail.com"
                    className="w-full pl-10 pr-3 py-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                    Mật khẩu *
                  </label>
                  <div className="relative">
                    <Lock size={16} className="absolute left-3.5 top-3 text-[#5F9EA0]" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Ít nhất 4 ký tự"
                      className="w-full pl-10 pr-3 py-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#367588] mb-1">
                    Xác nhận mật khẩu *
                  </label>
                  <div className="relative">
                    <Lock size={16} className="absolute left-3.5 top-3 text-[#5F9EA0]" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu"
                      className="w-full pl-10 pr-3 py-2.5 border border-[#5F9EA0]/40 rounded-xl text-sm focus:border-[#008B8B] outline-none"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-[#008B8B] to-[#006D5B] hover:from-[#007575] hover:to-[#255456] text-white font-black py-3.5 rounded-xl shadow-md disabled:opacity-50 transition-all text-base mt-2"
              >
                {loading
                  ? 'Đang tạo tài khoản...'
                  : pendingClass
                  ? 'ĐĂNG KÝ & VÀO LỚP NGAY'
                  : role === 'teacher'
                  ? 'ĐĂNG KÝ TÀI KHOẢN GIÁO VIÊN'
                  : 'ĐĂNG KÝ TÀI KHOẢN HỌC SINH'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
