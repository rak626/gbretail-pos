"use client";
import React from "react";
import { reportError, toUserFacingError } from "@/lib/userFacingError";

interface Props { children: React.ReactNode; fallback?: React.ReactNode; }
interface State { hasError: boolean; message: string; }

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) { super(props); this.state = { hasError: false, message: "" }; }
  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: toUserFacingError(error).message };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    reportError(error, "boundary");
    if (process.env.NODE_ENV === "development") console.error("[ErrorBoundary]", info);
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? (
        <div className="p-6 text-center">
          <h2 className="text-lg font-semibold">Something went wrong</h2>
          <p className="text-sm text-muted-foreground mt-1">{this.state.message}</p>
          <button onClick={() => this.setState({ hasError: false, message: "" })} className="mt-4 px-4 py-2 border rounded">Try again</button>
        </div>
      );
    }
    return this.props.children;
  }
}
