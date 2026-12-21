import { supabase } from '../supabaseClient';

export const THEME_EVENT = 'onl-site-theme-updated';
const STORAGE_KEY = 'onl_learning_site_theme_v1';
const STYLE_TAG_ID = 'onl-site-theme-style';
const FONT_LINK_ID = 'onl-site-google-fonts';

export const DEFAULT_SITE_THEME = {
  presetId: 'teal',
  mode: 'light', // 'light' | 'warm' | 'dark'
  primaryColor: '#008B8B',
  primaryDark: '#006D5B',
  deepColor: '#255456',
  accentColor: '#20B2AA',
  softColor: '#AFEEEE',
  highlightColor: '#7FFFD4',
  surfaceColor: '#F4FAFA',
  fontFamily: 'system',
  headingFont: 'inherit',
  fontScale: 100, // 90 | 95 | 100 | 106 | 112
  borderRadius: 'normal', // 'sharp' | 'normal' | 'rounded'
};

export const THEME_PRESETS = [
  {
    id: 'teal',
    name: 'Teal / Cyan Mặc Định',
    desc: 'Bảng màu thương hiệu gốc Onl-Learning',
    primaryColor: '#008B8B',
    primaryDark: '#006D5B',
    deepColor: '#255456',
    accentColor: '#20B2AA',
    softColor: '#AFEEEE',
    highlightColor: '#7FFFD4',
    surfaceColor: '#F4FAFA',
  },
  {
    id: 'ocean',
    name: 'Xanh Đại Dương',
    desc: 'Học thuật, hiện đại, rõ nét',
    primaryColor: '#0284C7',
    primaryDark: '#0369A1',
    deepColor: '#0C4A6E',
    accentColor: '#0EA5E9',
    softColor: '#BAE6FD',
    highlightColor: '#7DD3FC',
    surfaceColor: '#F0F9FF',
  },
  {
    id: 'emerald',
    name: 'Xanh Ngọc Lục Bảo',
    desc: 'Tươi mát, dễ chịu khi học lâu',
    primaryColor: '#059669',
    primaryDark: '#047857',
    deepColor: '#064E3B',
    accentColor: '#10B981',
    softColor: '#A7F3D0',
    highlightColor: '#6EE7B7',
    surfaceColor: '#ECFDF5',
  },
  {
    id: 'royal',
    name: 'Tím Chàm Học Đường',
    desc: 'Năng động, chuyên nghiệp kiểu EdTech',
    primaryColor: '#4F46E5',
    primaryDark: '#4338CA',
    deepColor: '#1E1B4B',
    accentColor: '#6366F1',
    softColor: '#C7D2FE',
    highlightColor: '#A5B4FC',
    surfaceColor: '#EEF2FF',
  },
  {
    id: 'sunset',
    name: 'Cam San Hô Ấm Áp',
    desc: 'Nổi bật, tràn đầy năng lượng',
    primaryColor: '#EA580C',
    primaryDark: '#C2410C',
    deepColor: '#431407',
    accentColor: '#F97316',
    softColor: '#FED7AA',
    highlightColor: '#FDBA74',
    surfaceColor: '#FFF7ED',
  },
  {
    id: 'rose',
    name: 'Hồng Ruby Sang Trọng',
    desc: 'Ấn tượng, sắc nét và tinh tế',
    primaryColor: '#E11D48',
    primaryDark: '#BE123C',
    deepColor: '#4C0519',
    accentColor: '#F43F5E',
    softColor: '#FECDD3',
    highlightColor: '#FDA4AF',
    surfaceColor: '#FFF1F2',
  },
  {
    id: 'slate',
    name: 'Xám Than Tối Giản',
    desc: 'Tập trung tối đa vào nội dung đề thi',
    primaryColor: '#334155',
    primaryDark: '#1E293B',
    deepColor: '#0F172A',
    accentColor: '#475569',
    softColor: '#CBD5E1',
    highlightColor: '#94A3B8',
    surfaceColor: '#F8FAFC',
  },
];

export const FONT_OPTIONS = [
  {
    id: 'system',
    name: 'Mặc định hệ thống',
    desc: 'Hiển thị tức thì, quen thuộc trên mọi máy',
    css: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    googleSpec: null,
  },
  {
    id: 'be-vietnam',
    name: 'Be Vietnam Pro',
    desc: 'Thiết kế riêng cho dấu tiếng Việt siêu đẹp',
    css: '"Be Vietnam Pro", ui-sans-serif, system-ui, sans-serif',
    googleSpec: 'Be+Vietnam+Pro:wght@400;500;600;700;800;900',
  },
  {
    id: 'lexend',
    name: 'Lexend (Chống mỏi mắt)',
    desc: 'Tối ưu tốc độ đọc hiểu bài giảng & đề dài',
    css: '"Lexend", ui-sans-serif, system-ui, sans-serif',
    googleSpec: 'Lexend:wght@400;500;600;700;800',
  },
  {
    id: 'inter',
    name: 'Inter',
    desc: 'Hiện đại, sắc nét cho giao diện công nghệ',
    css: '"Inter", ui-sans-serif, system-ui, sans-serif',
    googleSpec: 'Inter:wght@400;500;600;700;800;900',
  },
  {
    id: 'plus-jakarta',
    name: 'Plus Jakarta Sans',
    desc: 'Trẻ trung, cân đối, chuẩn giáo dục số',
    css: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    googleSpec: 'Plus+Jakarta+Sans:wght@400;500;600;700;800',
  },
  {
    id: 'nunito',
    name: 'Nunito',
    desc: 'Tròn trịa, thân thiện với học sinh',
    css: '"Nunito", ui-sans-serif, system-ui, sans-serif',
    googleSpec: 'Nunito:wght@400;600;700;800;900',
  },
  {
    id: 'roboto',
    name: 'Roboto',
    desc: 'Chuẩn Google, cân bằng và dễ đọc',
    css: '"Roboto", ui-sans-serif, system-ui, sans-serif',
    googleSpec: 'Roboto:wght@400;500;700;900',
  },
  {
    id: 'quicksand',
    name: 'Quicksand',
    desc: 'Nét mềm hiện đại, sáng sủa',
    css: '"Quicksand", ui-sans-serif, system-ui, sans-serif',
    googleSpec: 'Quicksand:wght@400;500;600;700',
  },
  {
    id: 'merriweather',
    name: 'Merriweather (Có chân)',
    desc: 'Phong cách báo chí / tài liệu học thuật',
    css: '"Merriweather", Georgia, serif',
    googleSpec: 'Merriweather:wght@400;700;900',
  },
  {
    id: 'playfair',
    name: 'Playfair Display (Sang trọng)',
    desc: 'Rất đẹp khi chọn làm font Tiêu đề',
    css: '"Playfair Display", Georgia, serif',
    googleSpec: 'Playfair+Display:wght@600;700;800;900',
  },
];

function hexToRgba(hex, alpha) {
  const clean = String(hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `rgba(0, 139, 139, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function normalizeTheme(raw) {
  const merged = { ...DEFAULT_SITE_THEME, ...(raw && typeof raw === 'object' ? raw : {}) };
  merged.fontScale = Math.max(85, Math.min(120, Number(merged.fontScale) || 100));
  return merged;
}

export function getStoredSiteTheme() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SITE_THEME };
    return normalizeTheme(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SITE_THEME };
  }
}

function ensureGoogleFontsLoaded(fontIds = []) {
  if (typeof document === 'undefined') return;
  const specs = Array.from(
    new Set(
      fontIds
        .map((id) => FONT_OPTIONS.find((f) => f.id === id)?.googleSpec)
        .filter(Boolean)
    )
  );

  const existing = document.getElementById(FONT_LINK_ID);
  if (specs.length === 0) {
    if (existing) existing.remove();
    return;
  }

  const href = `https://fonts.googleapis.com/css2?${specs
    .map((s) => `family=${s}`)
    .join('&')}&subset=vietnamese&display=swap`;

  if (existing) {
    if (existing.getAttribute('href') !== href) {
      existing.setAttribute('href', href);
    }
    return;
  }

  const link = document.createElement('link');
  link.id = FONT_LINK_ID;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

export function applySiteTheme(themeInput) {
  if (typeof document === 'undefined') return;
  const theme = normalizeTheme(themeInput);

  // 1. Tải Google Fonts nếu có chọn font tiếng Việt mở rộng
  const fontIdsToLoad = [theme.fontFamily];
  if (theme.headingFont && theme.headingFont !== 'inherit') {
    fontIdsToLoad.push(theme.headingFont);
  }
  ensureGoogleFontsLoaded(fontIdsToLoad);

  const bodyFontObj = FONT_OPTIONS.find((f) => f.id === theme.fontFamily) || FONT_OPTIONS[0];
  const headingFontObj =
    theme.headingFont && theme.headingFont !== 'inherit'
      ? FONT_OPTIONS.find((f) => f.id === theme.headingFont) || bodyFontObj
      : bodyFontObj;

  const root = document.documentElement;
  root.style.setProperty('--brand-primary', theme.primaryColor);
  root.style.setProperty('--brand-primary-hover', theme.primaryDark);
  root.style.setProperty('--brand-green', theme.primaryDark);
  root.style.setProperty('--brand-deep', theme.deepColor);
  root.style.setProperty('--brand-sea', theme.accentColor);
  root.style.setProperty('--brand-pale', theme.softColor);
  root.style.setProperty('--brand-aquamarine', theme.highlightColor);
  root.style.setProperty('--surface-canvas', theme.surfaceColor);
  root.style.setProperty('--site-font-family', bodyFontObj.css);
  root.style.setProperty('--site-heading-font', headingFontObj.css);
  root.dataset.siteMode = theme.mode;
  root.dataset.siteRadius = theme.borderRadius;

  const cssBlocks = [];

  // 2. Cỡ chữ & Font chữ toàn trang (giữ nguyên font KaTeX toán học và font-mono)
  const basePx = ((16 * theme.fontScale) / 100).toFixed(2);
  cssBlocks.push(`
    html { font-size: ${basePx}px; }
    body, button, input, select, textarea { font-family: ${bodyFontObj.css}; }
    h1, h2, h3, h4 { font-family: ${headingFontObj.css}; }
    .katex, .katex * { font-family: KaTeX_Main, "Times New Roman", serif; }
    .font-mono, code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
  `);

  // 3. Độ bo góc toàn trang
  if (theme.borderRadius === 'sharp') {
    cssBlocks.push(`
      .rounded-3xl { border-radius: 0.5rem !important; }
      .rounded-2xl { border-radius: 0.375rem !important; }
      .rounded-xl { border-radius: 0.25rem !important; }
    `);
  } else if (theme.borderRadius === 'rounded') {
    cssBlocks.push(`
      .rounded-3xl { border-radius: 2rem !important; }
      .rounded-2xl { border-radius: 1.5rem !important; }
      .rounded-xl { border-radius: 1.125rem !important; }
    `);
  }

  // 4. Áp dụng bảng màu tùy chỉnh trên toàn bộ các trang khi khác mặc định Teal
  const isDefaultPalette =
    theme.primaryColor.toUpperCase() === DEFAULT_SITE_THEME.primaryColor &&
    theme.primaryDark.toUpperCase() === DEFAULT_SITE_THEME.primaryDark &&
    theme.deepColor.toUpperCase() === DEFAULT_SITE_THEME.deepColor &&
    theme.accentColor.toUpperCase() === DEFAULT_SITE_THEME.accentColor &&
    theme.surfaceColor.toUpperCase() === DEFAULT_SITE_THEME.surfaceColor;

  const effectiveSurface =
    theme.mode === 'warm'
      ? '#FAF6EE'
      : theme.mode === 'dark'
      ? '#0B1619'
      : theme.surfaceColor;

  if (!isDefaultPalette || theme.mode !== 'light') {
    const p = theme.primaryColor;
    const pDark = theme.primaryDark;
    const deep = theme.deepColor;
    const acc = theme.accentColor;
    const soft = theme.softColor;
    const hi = theme.highlightColor;
    const softTint = hexToRgba(p, 0.12);
    const softTintHover = hexToRgba(p, 0.2);
    const softBorder = hexToRgba(p, 0.28);

    cssBlocks.push(`
      body, [class*="bg-[#F4FAFA]"] { background-color: ${effectiveSurface} !important; }
      .bg-\\[\\#008B8B\\] { background-color: ${p} !important; }
      .hover\\:bg-\\[\\#008B8B\\]:hover { background-color: ${p} !important; }
      .bg-\\[\\#006D5B\\], .bg-\\[\\#007575\\] { background-color: ${pDark} !important; }
      .hover\\:bg-\\[\\#006D5B\\]:hover, .hover\\:bg-\\[\\#007575\\]:hover { background-color: ${pDark} !important; }
      .bg-\\[\\#255456\\], .bg-\\[\\#255456\\]\\/95, .bg-\\[\\#255456\\]\\/90 { background-color: ${deep} !important; }
      .hover\\:bg-\\[\\#255456\\]:hover { background-color: ${deep} !important; }
      .bg-\\[\\#20B2AA\\], .bg-\\[\\#367588\\] { background-color: ${acc} !important; }
      .bg-\\[\\#7FFFD4\\] { background-color: ${hi} !important; }
      [class*="bg-[#AFEEEE]/"], [class*="bg-[#7FFFD4]/"] { background-color: ${softTint} !important; }
      [class*="hover:bg-[#AFEEEE]"]:hover, [class*="hover:bg-[#7FFFD4]"]:hover { background-color: ${softTintHover} !important; }

      .text-\\[\\#008B8B\\], .text-\\[\\#008080\\], .text-\\[\\#007575\\], .text-\\[\\#006D5B\\] { color: ${p} !important; }
      .hover\\:text-\\[\\#008B8B\\]:hover, .hover\\:text-\\[\\#007575\\]:hover, .group:hover .group-hover\\:text-\\[\\#008B8B\\] { color: ${p} !important; }
      .text-\\[\\#255456\\] { color: ${theme.mode === 'dark' ? '#E6F4F4' : deep} !important; }
      .text-\\[\\#367588\\], .text-\\[\\#5F9EA0\\] { color: ${theme.mode === 'dark' ? '#94B8BC' : acc} !important; }
      .text-\\[\\#7FFFD4\\] { color: ${hi} !important; }
      .text-\\[\\#AFEEEE\\] { color: ${soft} !important; }

      .border-\\[\\#008B8B\\], .focus\\:border-\\[\\#008B8B\\]:focus, .hover\\:border-\\[\\#008B8B\\]:hover { border-color: ${p} !important; }
      [class*="border-[#AFEEEE]"], [class*="border-[#48D1CC]"], [class*="border-[#5F9EA0]"] { border-color: ${softBorder} !important; }

      [class*="from-[#255456]"] { --tw-gradient-from: ${deep} !important; }
      [class*="from-[#008B8B]"], [class*="from-[#007575]"] { --tw-gradient-from: ${p} !important; }
      [class*="from-[#20B2AA]"] { --tw-gradient-from: ${acc} !important; }
      [class*="via-[#007575]"], [class*="via-[#008B8B]"], [class*="via-[#006D5B]"] { --tw-gradient-via: ${pDark} !important; }
      [class*="to-[#20B2AA]"], [class*="to-[#367588]"], [class*="to-[#40E0D0]"] { --tw-gradient-to: ${acc} !important; }
      [class*="to-[#006D5B]"], [class*="to-[#008B8B]"], [class*="to-[#007575]"] { --tw-gradient-to: ${pDark} !important; }

      .custom-scrollbar::-webkit-scrollbar-thumb { background: ${acc}; }
      .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: ${p}; }
    `);
  }

  // 5. Chế độ Giấy ấm (Warm Paper) & Giao diện Tối (Dark Mode)
  if (theme.mode === 'warm') {
    cssBlocks.push(`
      body { background-color: #FAF6EE !important; color: #2C241B !important; }
      .bg-white, .bg-white\\/95 { background-color: #FFFDF8 !important; }
    `);
  } else if (theme.mode === 'dark') {
    cssBlocks.push(`
      body { background-color: #0B1619 !important; color: #E6F4F4 !important; }
      .bg-white, .bg-white\\/95 { background-color: #132428 !important; color: #E6F4F4 !important; }
      header, aside { background-color: #102024 !important; }
      .text-gray-700, .text-gray-600 { color: #CBE0E2 !important; }
      .text-gray-500, .text-gray-400 { color: #8FB0B4 !important; }
      .border-gray-100, .border-gray-200 { border-color: #1F3940 !important; }
      input, select, textarea { background-color: #0E1D21 !important; color: #F0FAFA !important; border-color: #274850 !important; }
      input::placeholder, textarea::placeholder { color: #6E9499 !important; }
    `);
  }

  let styleEl = document.getElementById(STYLE_TAG_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_TAG_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = cssBlocks.join('\n');
}

export async function loadAndApplySiteThemeFromSupabase() {
  const localTheme = getStoredSiteTheme();
  applySiteTheme(localTheme);

  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('config')
      .eq('id', 'appearance')
      .maybeSingle();

    if (!error && data?.config) {
      const merged = normalizeTheme(data.config);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      applySiteTheme(merged);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(THEME_EVENT));
      }
      return { theme: merged, supabaseReady: true };
    }
    return { theme: localTheme, supabaseReady: !error };
  } catch {
    return { theme: localTheme, supabaseReady: false };
  }
}

export async function saveSiteTheme(themeInput) {
  const clean = normalizeTheme(themeInput);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Bỏ qua
  }
  applySiteTheme(clean);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  try {
    const { error } = await supabase.from('site_settings').upsert(
      [
        {
          id: 'appearance',
          config: clean,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'id' }
    );
    if (!error) return { theme: clean, savedToSupabase: true };
    return { theme: clean, savedToSupabase: false, error };
  } catch (error) {
    return { theme: clean, savedToSupabase: false, error };
  }
}
