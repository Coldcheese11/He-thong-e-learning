import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Bọc chuyển cảnh mượt chuẩn iPhone và tự cuộn mượt về đầu trang mỗi khi chuyển đường dẫn.
 * Tự gỡ class animation ngay khi kết thúc (~260ms) để container không bao giờ giữ transform
 * hay bẫy position: fixed của bất kỳ Lightbox / Modal nào bên trong.
 */
function AnimatedRouteContainer({ children, className = '' }) {
  const [animating, setAnimating] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setAnimating(false), 320);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      onAnimationEnd={() => setAnimating(false)}
      className={`${animating ? 'ios-page-enter ' : ''}${className}`.trim()}
    >
      {children}
    </div>
  );
}

export default function IosPageTransition({ children, className = '', scrollTopOnNavigate = true }) {
  const location = useLocation();

  useEffect(() => {
    if (!scrollTopOnNavigate || location.hash) return;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname, location.hash, scrollTopOnNavigate]);

  return (
    <AnimatedRouteContainer key={location.pathname} className={className}>
      {children}
    </AnimatedRouteContainer>
  );
}
