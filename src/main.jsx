import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { applySiteTheme, getStoredSiteTheme } from './utils/siteTheme';

// Tự động hồi phục khi trình duyệt giữ cache bản build cũ sau khi Cloudflare/Vercel vừa deploy mới
const RELOAD_GUARD_KEY = 'onl_chunk_reload_at';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || 0);
    if (Date.now() - last > 10000) {
      sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

// Áp dụng ngay cấu hình giao diện & font chữ trước lần render đầu tiên (an toàn nếu localStorage lỗi)
try {
  applySiteTheme(getStoredSiteTheme());
} catch (err) {
  console.warn('Khôi phục giao diện mặc định do cấu hình cục bộ lỗi:', err);
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
