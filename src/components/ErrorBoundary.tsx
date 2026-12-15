import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected hiccup happened.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen game-sky-bg flex items-center justify-center p-6">
          <div className="max-w-lg w-full bubble-card rounded-3xl p-6 space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#0C2538]">
              Something interrupted Prophet
            </h1>
            <p className="text-sm text-[#4C718D] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-3d px-5 py-2.5 text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] border-b-4 border-[#0369A1] rounded-2xl transition-colors cursor-pointer"
            >
              Reload game
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
