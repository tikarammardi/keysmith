// Top-level error boundary: a render/module crash shows a recoverable screen
// instead of a silent blank page. Mirrors the original's app-shell layout so
// the failure state is unmistakably our app, not a broken browser tab.

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // keep it on the console for engineers
    console.error('[keysmith] crashed:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-xl px-6 py-24 text-center">
          <div className="font-mono text-4xl font-black text-acc">K</div>
          <div className="mt-4 font-mono text-lg font-bold text-fg">Something broke here.</div>
          <div
            className="mt-3 truncate font-mono text-xs text-mut"
            title={this.state.error.message}
          >
            {this.state.error.message}
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-lg bg-acc px-4 py-2 font-mono text-sm font-semibold text-onacc transition-opacity hover:opacity-90"
          >
            reload the app
          </button>
          <div className="mt-3 font-mono text-[10px] text-mut">
            if it keeps breaking, your saved progress lives in localStorage only —
            reloading is safe
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// commit-85: feat(web): ErrorBoundary component

// commit-82: feat(web): ErrorBoundary component

// c81: feat(web): ErrorBoundary component
