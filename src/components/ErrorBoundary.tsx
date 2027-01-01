// src/components/ErrorBoundary.tsx

import React, { Component, ErrorInfo, ReactNode } from "react";
import {
  Warning,
  ArrowClockwise,
} from "@phosphor-icons/react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[ROOT ERROR]", error);
    console.error("[ROOT ERROR MESSAGE]", error?.message);
    console.error("[ROOT ERROR STACK]", error?.stack);
    console.error("Uncaught Error Boundary catch:", error, errorInfo);

    // Check for dynamic import chunk failure
    const msg = error?.message || "";
    if (
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("Importing a module script failed") ||
      msg.includes("error loading dynamically imported module")
    ) {
      const reloadKey = "vite_chunk_reload_attempts";
      if (!sessionStorage.getItem(reloadKey)) {
        sessionStorage.setItem(reloadKey, "true");
        window.location.reload();
      }
    }
  }

  public handleReset = () => {
    sessionStorage.removeItem("vite_chunk_reload_attempts");
    sessionStorage.removeItem("vite_preload_reloaded");
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface flex flex-col items-center justify-center p-6 text-text font-sans">
          <div className="w-16 h-16 bg-error/15 rounded-2xl flex items-center justify-center mb-6 border border-error">
            <Warning size={32} className="text-error" />
          </div>
          <h2 className="text-2xl font-bold  mb-2">Something went wrong</h2>
          <p className="text-text text-sm max-w-md text-center mb-6">
            {this.state.error?.message || "An unexpected error interrupted application runtime."}
          </p>
          <button
            onClick={this.handleReset}
            className="flex items-center gap-2 bg-surface hover:bg-surface text-text font-bold px-6 py-3 rounded-xl transition-all text-sm   border border-line"
          >
            <ArrowClockwise size={16} />
            Reload Application
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
