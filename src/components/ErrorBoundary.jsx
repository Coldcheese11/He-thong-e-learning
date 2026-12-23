import React, { Component } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Đã xảy ra lỗi không mong muốn trong quá trình hiển thị.',
    };
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary caught an error:', error, info);
  }

  handleReload = () => {
    try {
      sessionStorage.removeItem('onl_chunk_reload_at');
    } catch {
      // ignore
    }
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('_r', String(Date.now()));
      window.location.replace(nextUrl.toString());
    } catch {
      window.location.reload();
    }
  };

  handleGoHome = () => {
    try {
      sessionStorage.removeItem('onl_chunk_reload_at');
    } catch {
      // ignore
    }
    this.setState({ hasError: false, errorMessage: '' });
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4FAFA] flex items-center justify-center p-6">
          <div className="bg-white rounded-3xl border border-[#AFEEEE] shadow-xl p-8 max-w-md w-full text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center mx-auto">
              <AlertTriangle size={34} />
            </div>
            <h1 className="text-xl font-black text-[#255456]">Trang vừa gặp sự cố hiển thị</h1>
            <p className="text-xs text-gray-500 bg-[#F4FAFA] border border-[#AFEEEE] rounded-xl p-3 font-mono break-words">
              {this.state.errorMessage}
            </p>
            <p className="text-xs text-gray-500 leading-relaxed">
              Nếu hệ thống vừa cập nhật phiên bản mới hoặc mạng chập chờn, hãy bấm{' '}
              <strong className="text-[#008B8B]">Tải lại trang</strong> để đồng bộ bản mới nhất.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#008B8B] hover:bg-[#006D5B] text-white px-5 py-3 rounded-xl font-bold text-sm transition-colors"
              >
                <RefreshCw size={16} /> Tải lại trang
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#F4FAFA] hover:bg-[#AFEEEE]/50 text-[#255456] border border-[#AFEEEE] px-5 py-3 rounded-xl font-bold text-sm transition-colors"
              >
                <Home size={16} /> Về Trang Chủ
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
