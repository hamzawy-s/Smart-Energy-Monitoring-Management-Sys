import { AlertTriangle } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Dashboard view error boundary caught:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="glass-panel border-red-200/80 bg-red-50/75 p-6 text-sm text-[#172554] dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-100">
          <div className="flex items-center gap-2.5 font-semibold text-[#EF4444] dark:text-red-400">
            <AlertTriangle className="h-4 w-4" />
            <span>Section rendering error</span>
          </div>
          <p className="mt-2 text-xs text-[#64748B] dark:text-red-200/85">
            {this.state.errorMessage || 'An unexpected interface error occurred.'}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            className="mt-4 rounded-xl border border-red-200 bg-white/90 px-4 py-2 text-xs font-medium text-[#EF4444] transition-colors hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300"
          >
            Retry View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
