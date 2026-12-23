import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Bọc chuyển cảnh mượt chuẩn iPhone (GPU transform + opacity, 60/120fps)
 * và tự cuộn mượt về đầu trang mỗi khi chuyển đường dẫn.
 */
export default function IosPageTransition({ children, className = '', scrollTopOnNavigate = true }) {
  const location = useLocation();

  useEffect(() => {
    if (!scrollTopOnNavigate || location.hash) return;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname, location.hash, scrollTopOnNavigate]);

  return (
    <div key={location.pathname} className={`ios-page-enter ${className}`}>
      {children}
    </div>
  );
}
