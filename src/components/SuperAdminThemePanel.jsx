import React, { useEffect, useState } from 'react';
import {
  Palette,
  Type,
  Save,
  RotateCcw,
  Sun,
  Moon,
  BookOpen,
  Check,
  Sparkles,
  Sliders,
  AlertCircle,
} from 'lucide-react';
import {
  DEFAULT_SITE_THEME,
  THEME_PRESETS,
  FONT_OPTIONS,
  getStoredSiteTheme,
  applySiteTheme,
  saveSiteTheme,
  loadAndApplySiteThemeFromSupabase,
} from '../utils/siteTheme';

const FONT_SCALE_OPTIONS = [
  { value: 90, label: '90% • Nhỏ gọn' },
  { value: 95, label: '95% • Vừa nhỏ' },
  { value: 100, label: '100% • Tiêu chuẩn' },
  { value: 106, label: '106% • Lớn dễ đọc' },
  { value: 112, label: '112% • Rất lớn' },
];

const RADIUS_OPTIONS = [
  { id: 'sharp', label: 'Vuông vức sắc nét', previewClass: 'rounded' },
  { id: 'normal', label: 'Bo góc tiêu chuẩn', previewClass: 'rounded-xl' },
  { id: 'rounded', label: 'Bo tròn mềm mại', previewClass: 'rounded-3xl' },
];

const MODE_OPTIONS = [
  {
    id: 'light',
    label: 'Chế độ Sáng',
    desc: 'Nền sáng trong trẻo, sắc nét',
    icon: Sun,
    previewBg: '#F4FAFA',
    previewCard: '#FFFFFF',
  },
  {
    id: 'warm',
    label: 'Giấy Kem Dịu Mắt',
    desc: 'Giảm ánh sáng xanh khi đọc đề lâu',
    icon: BookOpen,
    previewBg: '#FAF6EE',
    previewCard: '#FFFDF8',
  },
  {
    id: 'dark',
    label: 'Giao Diện Tối (Dark)',
    desc: 'Học ban đêm thoải mái, không chói',
    icon: Moon,
    previewBg: '#0B1619',
    previewCard: '#132428',
  },
];

export default function SuperAdminThemePanel({ onSaved }) {
  const [draft, setDraft] = useState(() => getStoredSiteTheme());
  const [saving, setSaving] = useState(false);
  const [supabaseReady, setSupabaseReady] = useState(true);
  const [hasUnsaved, setHasUnsaved] = useState(false);

  useEffect(() => {
    let active = true;
    loadAndApplySiteThemeFromSupabase().then((res) => {
      if (!active) return;
      setDraft(res.theme);
      setSupabaseReady(res.supabaseReady);
    });
    return () => {
      active = false;
    };
  }, []);

  const updateDraft = (patch) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      applySiteTheme(next); // Xem trước trực tiếp ngay lập tức
      return next;
    });
    setHasUnsaved(true);
  };

  const handleSelectPreset = (preset) => {
    updateDraft({
      presetId: preset.id,
      primaryColor: preset.primaryColor,
      primaryDark: preset.primaryDark,
      deepColor: preset.deepColor,
      accentColor: preset.accentColor,
      softColor: preset.softColor,
      highlightColor: preset.highlightColor,
      surfaceColor: preset.surfaceColor,
    });
  };

  const handleResetDefault = async () => {
    if (!window.confirm('Khôi phục toàn bộ giao diện & font chữ về mặc định Teal/Cyan của Onl-Learning?')) {
      return;
    }
    setSaving(true);
    setDraft({ ...DEFAULT_SITE_THEME });
    const res = await saveSiteTheme(DEFAULT_SITE_THEME);
    setSupabaseReady(res.savedToSupabase);
    setHasUnsaved(false);
    setSaving(false);
    if (onSaved) {
      onSaved(
        res.savedToSupabase
          ? '✅ Đã khôi phục giao diện mặc định & đồng bộ toàn hệ thống!'
          : '✅ Đã khôi phục giao diện mặc định (lưu trên trình duyệt này).'
      );
    }
  };

  const handleSaveTheme = async () => {
    setSaving(true);
    const res = await saveSiteTheme(draft);
    setSupabaseReady(res.savedToSupabase);
    setHasUnsaved(false);
    setSaving(false);
    if (onSaved) {
      onSaved(
        res.savedToSupabase
          ? '✅ Đã lưu giao diện & font chữ lên Supabase! Tất cả trang Học sinh & Giáo viên sẽ tự động áp dụng.'
          : '✅ Đã áp dụng giao diện cục bộ. Hãy chạy mục 15 trong supabase_migration.sql để đồng bộ sang mọi thiết bị!'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* THANH HÀNH ĐỘNG ĐẦU TRANG */}
      <div className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-[#255456] flex items-center gap-2">
            <Palette className="text-[#008B8B]" size={22} /> Điều Chỉnh Giao Diện & Font Chữ Toàn Hệ Thống
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Mọi thay đổi được <strong>xem trước trực tiếp ngay lập tức</strong>. Bấm <strong>Lưu & Áp dụng</strong> để đồng bộ cho toàn bộ Trang Chủ, Khóa Học, Luyện Đề, Lớp Học, Cộng Đồng và Cổng Giáo Viên.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefault}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#5F9EA0]/40 bg-[#F4FAFA] hover:bg-[#AFEEEE]/40 text-[#255456] text-xs sm:text-sm font-bold transition-colors"
          >
            <RotateCcw size={15} /> Khôi phục mặc định
          </button>
          <button
            type="button"
            onClick={handleSaveTheme}
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008B8B] hover:bg-[#006D5B] text-white text-xs sm:text-sm font-black shadow-md disabled:opacity-50 transition-colors"
          >
            <Save size={16} />
            {saving
              ? 'Đang lưu...'
              : hasUnsaved
              ? 'Lưu & Áp Dụng Toàn Web *'
              : 'Lưu & Áp Dụng Toàn Web'}
          </button>
        </div>
      </div>

      {!supabaseReady && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertCircle size={17} className="text-amber-600 shrink-0 mt-0.5" />
          <span>
            Bảng <code>site_settings</code> chưa được tạo trên Supabase. Hãy chạy mục 15 trong file{' '}
            <code>supabase_migration.sql</code> ở Supabase SQL Editor để giao diện bạn chỉnh tự động áp dụng cho tất cả máy của học sinh & giáo viên.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* CỘT TRÁI (7/12): CHẾ ĐỘ NỀN + BỘ MÀU + MÀU THỦ CÔNG */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. CHẾ ĐỘ HIỂN THỊ (SÁNG / GIẤY ẤM / TỐI) */}
          <div className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm space-y-3.5">
            <h3 className="font-black text-sm uppercase tracking-wider text-[#255456] flex items-center gap-2">
              <Sun size={16} className="text-[#008B8B]" /> 1. Chế độ ánh sáng toàn web
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {MODE_OPTIONS.map((m) => {
                const Icon = m.icon;
                const active = draft.mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateDraft({ mode: m.id })}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                      active
                        ? 'border-[#008B8B] bg-[#AFEEEE]/25 shadow-sm'
                        : 'border-gray-200 hover:border-[#48D1CC]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className="w-8 h-8 rounded-lg flex items-center justify-center border border-gray-200"
                        style={{ backgroundColor: m.previewBg }}
                      >
                        <Icon
                          size={16}
                          style={{ color: m.id === 'dark' ? '#7FFFD4' : '#008B8B' }}
                        />
                      </span>
                      {active && (
                        <span className="w-5 h-5 rounded-full bg-[#008B8B] text-white flex items-center justify-center">
                          <Check size={12} />
                        </span>
                      )}
                    </div>
                    <div className="font-black text-sm text-[#255456]">{m.label}</div>
                    <div className="text-[11px] text-gray-500 mt-0.5">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. BỘ MÀU GIAO DIỆN MẪU (PRESETS) */}
          <div className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm space-y-3.5">
            <h3 className="font-black text-sm uppercase tracking-wider text-[#255456] flex items-center gap-2">
              <Sparkles size={16} className="text-[#008B8B]" /> 2. Bộ màu giao diện mẫu (chọn nhanh 1 chạm)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {THEME_PRESETS.map((preset) => {
                const active = draft.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className={`p-3.5 rounded-2xl border-2 text-left transition-all flex items-center justify-between gap-3 ${
                      active
                        ? 'border-[#008B8B] bg-[#AFEEEE]/25 shadow-sm'
                        : 'border-gray-200 hover:border-[#48D1CC]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-black text-sm text-[#255456] flex items-center gap-1.5">
                        {preset.name}
                        {active && <Check size={14} className="text-[#008B8B] shrink-0" />}
                      </div>
                      <div className="text-[11px] text-gray-500 truncate mt-0.5">{preset.desc}</div>
                    </div>
                    <div className="flex items-center -space-x-1.5 shrink-0">
                      {[preset.deepColor, preset.primaryColor, preset.accentColor, preset.softColor].map(
                        (hex, i) => (
                          <span
                            key={i}
                            className="w-5 h-5 rounded-full border-2 border-white shadow-xs"
                            style={{ backgroundColor: hex }}
                          />
                        )
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. CHỈNH MÀU THỦ CÔNG CHI TIẾT */}
          <div className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm space-y-3.5">
            <h3 className="font-black text-sm uppercase tracking-wider text-[#255456] flex items-center gap-2">
              <Sliders size={16} className="text-[#008B8B]" /> 3. Tùy chỉnh từng mã màu thủ công
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { key: 'primaryColor', label: 'Màu chính (Nút / Tab)' },
                { key: 'primaryDark', label: 'Màu đậm (Hover / Banner)' },
                { key: 'deepColor', label: 'Màu tiêu đề & Header' },
                { key: 'accentColor', label: 'Màu phụ nhấn' },
                { key: 'softColor', label: 'Màu viền & nền nhạt' },
                { key: 'surfaceColor', label: 'Màu nền trang' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl border border-[#AFEEEE] bg-[#F4FAFA] cursor-pointer hover:border-[#008B8B]"
                >
                  <input
                    type="color"
                    value={draft[item.key]}
                    onChange={(e) =>
                      updateDraft({ presetId: 'custom', [item.key]: e.target.value.toUpperCase() })
                    }
                    className="w-8 h-8 rounded-lg border-0 cursor-pointer bg-transparent shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#255456] truncate">{item.label}</div>
                    <div className="text-[10px] font-mono text-[#5F9EA0]">{draft[item.key]}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* CỘT PHẢI (5/12): FONT CHỮ TIẾNG VIỆT + CỠ CHỮ + BO GÓC + XEM TRƯỚC */}
        <div className="lg:col-span-5 space-y-6">
          {/* 4. FONT CHỮ HIỂN THỊ */}
          <div className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm space-y-4">
            <h3 className="font-black text-sm uppercase tracking-wider text-[#255456] flex items-center gap-2">
              <Type size={16} className="text-[#008B8B]" /> 4. Font chữ & Cỡ chữ hiển thị
            </h3>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#367588]">
                Font chữ nội dung chính (toàn bộ trang)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1 custom-scrollbar">
                {FONT_OPTIONS.map((font) => {
                  const active = draft.fontFamily === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => updateDraft({ fontFamily: font.id })}
                      className={`p-2.5 rounded-xl border-2 text-left transition-all ${
                        active
                          ? 'border-[#008B8B] bg-[#AFEEEE]/25 shadow-xs'
                          : 'border-gray-200 hover:border-[#48D1CC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-[#255456] truncate">{font.name}</span>
                        {active && <Check size={13} className="text-[#008B8B] shrink-0" />}
                      </div>
                      <div className="text-[10px] text-gray-500 truncate mt-0.5">{font.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#367588] mb-1">
                Font chữ Tiêu đề (H1, H2, H3...)
              </label>
              <select
                value={draft.headingFont}
                onChange={(e) => updateDraft({ headingFont: e.target.value })}
                className="w-full px-3 py-2.5 bg-[#F4FAFA] border border-[#5F9EA0]/40 rounded-xl text-xs font-bold text-[#255456] outline-none focus:border-[#008B8B]"
              >
                <option value="inherit">Giống font nội dung chính</option>
                {FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            {/* CỠ CHỮ TOÀN WEB */}
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#367588]">Cỡ chữ hiển thị toàn trang</label>
                <span className="text-xs font-black text-[#008B8B] bg-[#AFEEEE]/40 px-2 py-0.5 rounded-md">
                  {draft.fontScale}%
                </span>
              </div>
              <input
                type="range"
                min="88"
                max="116"
                step="2"
                value={draft.fontScale}
                onChange={(e) => updateDraft({ fontScale: Number(e.target.value) })}
                className="w-full accent-[#008B8B] cursor-pointer"
              />
              <div className="flex flex-wrap gap-1.5">
                {FONT_SCALE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateDraft({ fontScale: opt.value })}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      draft.fontScale === opt.value
                        ? 'bg-[#008B8B] text-white border-[#008B8B]'
                        : 'bg-[#F4FAFA] text-[#255456] border-[#AFEEEE] hover:bg-[#AFEEEE]/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* BO GÓC GIAO DIỆN */}
            <div className="space-y-2 pt-2 border-t border-gray-100">
              <label className="block text-xs font-bold text-[#367588]">Kiểu bo góc thẻ & nút</label>
              <div className="grid grid-cols-3 gap-2">
                {RADIUS_OPTIONS.map((r) => {
                  const active = draft.borderRadius === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => updateDraft({ borderRadius: r.id })}
                      className={`p-2.5 border-2 text-center text-[11px] font-bold transition-all ${r.previewClass} ${
                        active
                          ? 'border-[#008B8B] bg-[#AFEEEE]/30 text-[#007575]'
                          : 'border-gray-200 text-gray-600 hover:border-[#48D1CC]'
                      }`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 5. KHUNG XEM TRƯỚC MẪU HIỂN THỊ */}
          <div className="bg-white rounded-2xl border border-[#AFEEEE] p-5 shadow-sm space-y-3">
            <div className="text-xs font-black uppercase tracking-wider text-[#5F9EA0]">
              Xem trước nhanh trên giao diện học sinh
            </div>
            <div className="rounded-2xl overflow-hidden border border-[#AFEEEE]">
              <div className="bg-gradient-to-r from-[#255456] via-[#007575] to-[#20B2AA] p-4 text-white">
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-white/20 text-[#7FFFD4]">
                  Onl-Learning 2026
                </span>
                <h4 className="text-lg font-black mt-1.5">Chinh phục điểm 10 cùng Giáo viên</h4>
                <p className="text-xs text-[#AFEEEE] mt-0.5">
                  Tiếng Việt có dấu rõ nét: Ă Â Đ Ê Ô Ơ Ư — học trực tuyến & luyện thi thông minh.
                </p>
              </div>
              <div className="p-4 bg-[#F4FAFA] flex items-center justify-between gap-3">
                <div className="text-xs text-[#255456] font-semibold">
                  Cỡ chữ hiện tại: <strong>{draft.fontScale}%</strong>
                </div>
                <span className="px-4 py-2 rounded-xl bg-[#008B8B] text-white text-xs font-bold shadow-xs">
                  Bắt đầu học
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
