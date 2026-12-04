import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

/** Last line of defence: a render error must not leave a blank page. Nothing leaves the browser. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Page crashed', error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="flow solo" role="alert">
        <h1 className="title">Something went wrong.</h1>
        <p>The page could not be shown. Reload to continue.</p>
        <div className="row"><button className="btn" type="button" onClick={() => location.reload()}>Reload</button></div>
      </section>
    );
  }
}
