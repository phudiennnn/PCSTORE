import { Component } from 'react';

export default class StoreBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    // Never log the request, its token or customer input.
    console.error('PCSTORE không thể hiển thị trang', error.name);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Không thể hiển thị trang</h1>
        <p className="my-4 text-slate-600">
          Kiểm tra kết nối rồi tải lại. Nếu vừa đặt hàng, hãy kiểm tra đơn trước khi đặt lại.
        </p>
        <button
          className="rounded-xl bg-brand-600 px-6 py-3 font-semibold text-white"
          onClick={() => window.location.reload()}
        >
          Tải lại trang
        </button>
      </main>
    );
  }
}
