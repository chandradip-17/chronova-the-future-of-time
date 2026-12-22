import { Component, type ReactNode } from 'react';
import { Button } from './ui';

/** Keeps one broken view from taking the whole clock down. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error) {
    console.error('CHRONOVA view failed', error);
  }
  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto grid min-h-[60vh] max-w-lg place-content-center gap-3 p-6">
        <h1 className="text-2xl">This view stopped working</h1>
        <p className="text-muted">Your saved data is untouched. Details: {this.state.error.message}</p>
        <div className="flex gap-3">
          <Button look="primary" onClick={() => this.setState({ error: null })}>Try again</Button>
          <Button onClick={() => location.reload()}>Reload the app</Button>
        </div>
      </div>
    );
  }
}
