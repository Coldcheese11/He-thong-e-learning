import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { User, Key, Save, ShieldCheck, Phone, Mail, ArrowLeft, LogIn, LogOut, School } from 'lucide-react';
import { clearAuthSession, hashPassword } from '../utils/authSecurity';
import { getUserSchoolName, setUserSchoolLocal } from '../utils/schoolMeta';

export default function Profile() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const fetchUser = async () => {
      const userId = localStorage.getItem('user_id');
      const fallbackUser = {
        id: 'local_preview',
        full_name: localStorage.getItem('user_name') || 'Khách (Chưa đăng nhập)',
        email: localStorage.getItem('user_email') || '',
        phone_number: '',
        role: localStorage.getItem('user_role') || 'student',
        isLocalPreview: true,
      };

      if (!userId) {
        setUser(fallbackUser);
        setFullName(fallbackUser.full_name);
        setPhoneNumber('');
        setSchoolName(localStorage.getItem('user_school') || '');
        return;
      }

      try {
        const { data, error } = await supabase.from('users').select('*').eq('id', userId).single();
        if (error || !data) throw error || new Error('Không tìm thấy tài khoản');
        const resolvedSchool = getUserSchoolName(data);
        setUser({ ...data, school_name: resolvedSchool });
        setFullName(data.full_name || '');
        setPhoneNumber(data.phone_number || '');
        setSchoolName(resolvedSchool);
      } catch {
        setUser(fallbackUser);
        setFullName(fallbackUser.full_name);
        setPhoneNumber('');
        setSchoolName(localStorage.getItem('user_school') || '');
      }
    };
    fetchUser();
  }, []);

  const handleLogout = () => {
    clearAuthSession();
    navigate('/auth');
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      if (user?.isLocalPreview) {
        localStorage.setItem('user_name', fullName);
        window.dispatchEvent(new Event('onl-auth-updated'));
        setUser({ ...user, full_name: fullName });
        setMessage('✅ Đã lưu tên hiển thị tạm thời. Hãy đăng nhập/đăng ký để đồng bộ lên đám mây!');
        setPassword('');
        return;
      }

      const cleanSchool = schoolName.trim();
      const baseUpdateData = {
        full_name: fullName.trim(),
        phone_number: phoneNumber.trim() || null,
      };
      if (password.trim() !== '') {
        if (password.trim().length < 6) {
          setMessage('❌ Mật khẩu mới cần ít nhất 6 ký tự.');
          setLoading(false);
          return;
        }
        baseUpdateData.password_hash = await hashPassword(password.trim());
      }

      let { error } = await supabase
        .from('users')
        .update({ ...baseUpdateData, school_name: cleanSchool || null })
        .eq('id', user.id);

      if (error && /school_name|column|schema/i.test(error.message || '')) {
        const retry = await supabase.from('users').update(baseUpdateData).eq('id', user.id);
        error = retry.error;
      }
      if (error) throw error;

      localStorage.setItem('user_name', fullName.trim());
      if (cleanSchool) localStorage.setItem('user_school', cleanSchool);
      else localStorage.removeItem('user_school');
      setUserSchoolLocal(user.id, cleanSchool);
      setUser((prev) => (prev ? { ...prev, full_name: fullName.trim(), school_name: cleanSchool } : prev));
      window.dispatchEvent(new Event('onl-auth-updated'));
      setMessage('✅ Cập nhật thông tin thành công!');
      setPassword('');
    } catch (error) {
      setMessage('❌ Lỗi: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  if (!user) return <div className="p-10 text-center text-[#008B8B] font-bold">Đang tải thông tin...</div>;

  return (
    <div className="max-w-4xl mx-auto p-6 md:p-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-sm font-bold text-[#367588] hover:text-[#008B8B] bg-white px-4 py-2 rounded-xl border border-[#AFEEEE] shadow-sm transition-colors"
        >
          <ArrowLeft size={16} /> Về Trang Chủ
        </button>

        {user.isLocalPreview ? (
          <Link
            to="/auth"
            className="inline-flex items-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-4 py-2 rounded-xl text-sm font-bold shadow-sm transition-colors"
          >
            <LogIn size={16} /> Đăng nhập / Đăng ký tài khoản chính thức
          </Link>
        ) : (
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 px-4 py-2 rounded-xl text-sm font-bold transition-colors"
          >
            <LogOut size={16} /> Đăng xuất
          </button>
        )}
      </div>

      {/* Banner Cá Nhân */}
      <div className="bg-gradient-to-r from-[#255456] via-[#008B8B] to-[#20B2AA] rounded-3xl p-8 md:p-10 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 opacity-10 transform scale-150 translate-x-10 -translate-y-10">
          <ShieldCheck size={250} />
        </div>
        <div className="relative z-10 flex items-center gap-6">
          <div className="h-20 w-20 md:h-24 md:w-24 bg-white text-[#007575] rounded-full flex items-center justify-center font-black text-3xl md:text-4xl shadow-lg border-4 border-[#AFEEEE] shrink-0">
            {(fullName || 'U').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl md:text-3xl font-black truncate">{fullName}</h1>
            <p className="text-[#AFEEEE] mt-1.5 flex items-center flex-wrap gap-2">
              <span className="uppercase tracking-wider font-bold text-xs bg-[#255456] px-3 py-1 rounded-full">
                Vai trò:{' '}
                {user.role === 'super_admin'
                  ? 'Quản Trị Viên'
                  : user.role === 'teacher'
                  ? 'Giáo Viên'
                  : 'Học Sinh'}
              </span>
              {user.email && <span className="text-xs font-medium">{user.email}</span>}
              {schoolName && (
                <span className="inline-flex items-center gap-1 text-xs font-bold bg-white/15 px-2.5 py-0.5 rounded-full">
                  <School size={12} /> {schoolName}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Form Cập Nhật */}
      <div className="bg-white rounded-3xl shadow-sm border border-[#AFEEEE]/60 p-7 md:p-10">
        <h2 className="text-2xl font-bold text-[#255456] mb-6 flex items-center gap-2 border-b border-[#AFEEEE]/50 pb-4">
          <User className="text-[#008B8B]" /> Cài đặt tài khoản
        </h2>

        <form onSubmit={handleUpdate} className="space-y-5 max-w-2xl">
          {/* Email đăng nhập */}
          <div>
            <label className="block text-sm font-bold text-[#255456] mb-1.5">Email đăng nhập</label>
            <div className="relative">
              <Mail className="absolute left-4 top-3.5 text-[#5F9EA0]" size={18} />
              <input
                type="text"
                disabled
                value={user.email || 'Chưa đăng ký tài khoản'}
                className="w-full pl-11 pr-4 py-3 bg-[#F4FAFA] border border-[#5F9EA0]/30 rounded-xl text-gray-500 font-mono text-sm cursor-not-allowed"
              />
            </div>
          </div>

          {/* Tên hiển thị */}
          <div>
            <label className="block text-sm font-bold text-[#255456] mb-1.5">Tên hiển thị công khai</label>
            <div className="relative">
              <User className="absolute left-4 top-3.5 text-[#008B8B]" size={18} />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full pl-11 pr-4 py-3 border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none transition-all text-sm"
                placeholder="Nhập họ và tên..."
              />
            </div>
          </div>

          {/* Trường học / Đơn vị công tác */}
          <div>
            <label className="block text-sm font-bold text-[#255456] mb-1.5">
              Trường học / Đơn vị (Để trống nếu muốn xóa)
            </label>
            <div className="relative">
              <School className="absolute left-4 top-3.5 text-[#5F9EA0]" size={18} />
              <input
                type="text"
                disabled={user.isLocalPreview}
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="VD: THPT Chu Văn An, Hà Nội..."
                className="w-full pl-11 pr-4 py-3 border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none transition-all text-sm disabled:bg-[#F4FAFA]"
              />
            </div>
          </div>

          {/* Số điện thoại */}
          <div>
            <label className="block text-sm font-bold text-[#255456] mb-1.5">Số điện thoại liên hệ</label>
            <div className="relative">
              <Phone className="absolute left-4 top-3.5 text-[#5F9EA0]" size={18} />
              <input
                type="tel"
                disabled={user.isLocalPreview}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Nhập số điện thoại..."
                className="w-full pl-11 pr-4 py-3 border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none transition-all text-sm disabled:bg-[#F4FAFA]"
              />
            </div>
          </div>

          {/* Đổi mật khẩu */}
          {!user.isLocalPreview && (
            <div className="pt-4 border-t border-gray-100">
              <label className="block text-sm font-bold text-[#255456] mb-1.5">
                Đổi mật khẩu mới (Bỏ trống nếu không đổi)
              </label>
              <div className="relative">
                <Key className="absolute left-4 top-3.5 text-[#5F9EA0]" size={18} />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 border border-[#5F9EA0]/40 rounded-xl focus:border-[#008B8B] focus:ring-2 focus:ring-[#AFEEEE] outline-none transition-all text-sm"
                  placeholder="Nhập mật khẩu mới..."
                />
              </div>
            </div>
          )}

          {message && (
            <div
              className={`p-4 rounded-xl text-sm font-medium ${
                message.includes('✅')
                  ? 'bg-[#7FFFD4]/25 text-[#006D5B] border border-[#20B2AA]/40'
                  : 'bg-red-50 text-red-700 border border-red-200'
              }`}
            >
              {message}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="bg-[#008B8B] text-white px-7 py-3.5 rounded-xl font-bold text-base hover:bg-[#006D5B] transition-all flex items-center justify-center gap-2 shadow-md shadow-[#48D1CC]/25"
            >
              <Save size={18} /> {loading ? 'Đang lưu...' : 'Lưu Thay Đổi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
