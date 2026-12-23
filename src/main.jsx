import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { applySiteTheme, getStoredSiteTheme } from './utils/siteTheme';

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
