import React, { Component, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "Une erreur inattendue s'est produite.",
    };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let friendlyText = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string; path?: string; operationType?: string };
      if (parsed.error && parsed.operationType) {
        friendlyText = `Opération refusée (${parsed.operationType}${parsed.path ? ` · ${parsed.path}` : ''}) : ${parsed.error}`;
      }
    } catch {
      // Texte brut conservé
    }

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-center gap-3 text-red-700 mb-4">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <h1 className="text-lg font-semibold font-display">Erreur d’exécution</h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed mb-6 break-words">{friendlyText}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Recharger l’application
          </button>
        </div>
      </div>
    );
  }
}
