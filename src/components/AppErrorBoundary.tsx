import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, Download, RotateCcw } from 'lucide-react';
import { downloadBackupFile } from '../services/storage';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  declare state: AppErrorBoundaryState;
  declare props: Readonly<AppErrorBoundaryProps>;

  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application boundary caught error:', error, errorInfo);
  }

  handleExportBackup = () => {
    try {
      downloadBackupFile();
    } catch (err) {
      console.error('Backup export fallback error:', err);
    }
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] p-4">
          <div className="max-w-md w-full surface-card p-6 sm:p-8 space-y-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
                Something went wrong
              </h1>
              <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                Your local protocols and drug database remain safely stored on this device. You can download a backup or reload the app.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full min-h-[44px] rounded-xl bg-[#007AFF] hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#1E8EFF] text-white text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(0,122,255,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reload App</span>
              </button>
              <button
                type="button"
                onClick={this.handleExportBackup}
                className="w-full min-h-[44px] rounded-xl border border-[var(--separator)] bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] text-[13.5px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#007AFF] dark:text-[#409CFF]" />
                <span>Download Backup (.json)</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
