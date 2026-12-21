import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { applySiteTheme, getStoredSiteTheme } from './utils/siteTheme';

// Áp dụng ngay cấu hình giao diện & font chữ trước lần render đầu tiên (tránh nhấp nháy)
applySiteTheme(getStoredSiteTheme());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
