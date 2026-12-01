import { Component, type ErrorInfo, type ReactNode } from "react";
import { type VeyaRuntime } from "@veya/runtime";
import { useVeya } from "./context.ts";

interface BoundaryProps {
  runtime: VeyaRuntime;
  id?: string;
  fallback?: ReactNode;
  children: ReactNode;
}

interface BoundaryState {
  failed: boolean;
}

class Boundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.runtime.emit({
      type: "error.uncaught",
      payload: {
        message: error.message,
        stack: error.stack ?? null,
        componentId: this.props.id ?? null,
        kind: "render",
        stackTrace: info.componentStack ?? null,
      },
    });
  }

  override render() {
    if (this.state.failed) {
      return this.props.fallback ?? null;
    }

    return this.props.children;
  }
}

export function VeyaErrorBoundary(props: {
  id?: string;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const runtime = useVeya();

  return (
    <Boundary runtime={runtime} id={props.id} fallback={props.fallback}>
      {props.children}
    </Boundary>
  );
}
