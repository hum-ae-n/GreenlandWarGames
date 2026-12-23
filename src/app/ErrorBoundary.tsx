import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { hasAutosave, loadAutosave } from '../features/save/saveStore';
import './ErrorBoundary.css';

// The store holds every rule of the game, so it is fetched only when something needs repair.
const importStore = () => import('./store');

interface State {
  error: Error | null;
  message: string | null;
}

/** The last line of defence: a readable screen with a way back into the game, never a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, message: null };

  static getDerivedStateFromError(error: Error): State {
    return { error, message: null };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('The game stopped:', error, info.componentStack);
  }

  private repair(run: (store: Awaited<ReturnType<typeof importStore>>) => void): void {
    importStore().then(store => {
      run(store);
      this.setState({ error: null, message: null });
    }).catch(() => this.setState({ message: 'The game could not be loaded. Check your connection and reload the page.' }));
  }

  private resume = (): void => {
    const result = loadAutosave();
    if (result.status === 'ok') {
      this.repair(store => store.loadSession(result.session));
    } else {
      this.setState({
        message: result.status === 'none' ? 'There is no saved match to resume.' : result.message,
      });
    }
  };

  private newGame = (): void => {
    this.repair(store => store.quit());
  };

  render(): ReactNode {
    const { error, message } = this.state;
    if (!error) return this.props.children;
    return (
      <main className="crash" role="alert">
        <div className="crash__card">
          <p className="crash__code">Signal lost</p>
          <h1>Something went wrong</h1>
          <p>
            The game hit a problem and stopped. The match is saved after every action, so you can pick it up where you
            left off.
          </p>
          {message && <p className="crash__message">{message}</p>}
          <div className="crash__actions">
            {hasAutosave() && (
              <button className="ui-btn ui-btn--primary" onClick={this.resume}>
                Resume last save
              </button>
            )}
            <button className="ui-btn" onClick={this.newGame}>
              New game
            </button>
          </div>
          <details>
            <summary>Technical details</summary>
            <pre>{error.message}</pre>
          </details>
        </div>
      </main>
    );
  }
}

interface MapBoundaryProps {
  children: ReactNode;
  /** Rendered in place of a map that failed. */
  fallback: ReactNode;
  onFail?: () => void;
}

/** Keeps a broken map from taking the rest of the game with it. */
export class MapErrorBoundary extends Component<MapBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('The map stopped:', error, info.componentStack);
    this.props.onFail?.();
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
