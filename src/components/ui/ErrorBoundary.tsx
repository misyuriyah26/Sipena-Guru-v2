import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SIPENA-MISP ErrorBoundary:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f5f7f6] dark:bg-[#0b1117] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-xl border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">Terjadi Gangguan Aplikasi</h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 break-words">
                  {this.state.message}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={this.handleReload} icon={<RefreshCw className="h-4 w-4" />}>
                Muat Ulang Halaman
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
