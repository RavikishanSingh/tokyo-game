import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'WebGL rendering error' };
  }

  componentDidCatch(error: Error): void {
    console.error('TOKYO: NEON REBIRTH runtime error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#060a14] text-white p-8">
          <div className="max-w-lg hud-glass rounded-2xl p-8 border border-pink-500/40 text-center space-y-4">
            <h1 className="text-2xl font-bold tracking-wider text-pink-400">RENDER RECOVERY</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              The 3D viewport encountered an error: <span className="font-mono text-xs text-cyan-300">{this.state.message}</span>
            </p>
            <p className="text-xs text-slate-400">
              Try reloading with WebGL 2 enabled or switching graphics to Low in Settings.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 rounded-lg bg-cyan-400 text-slate-950 font-bold tracking-wider hover:bg-cyan-300 transition"
            >
              RELOAD TOKYO
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
