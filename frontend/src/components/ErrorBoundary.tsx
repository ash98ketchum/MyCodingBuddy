import React from 'react';

const RELOADED_KEY = 'reloaded_for_update';
const RELOAD_AGAIN_MS = 60_000;

/** A page's code fails to load after a new version goes live, because the old files are gone. */
const isMissingCode = (error: Error) =>
  /dynamically imported module|importing a module script failed|unable to preload css/i.test(error.message);

interface Props {
  children: React.ReactNode;
  /** The error clears when this changes, so moving to another page works. */
  resetKey?: string;
}

/** Replaces a crashed page with a way forward instead of a blank screen. */
export class ErrorBoundary extends React.Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    if (!isMissingCode(error) || !navigator.onLine) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(RELOADED_KEY)) < RELOAD_AGAIN_MS) return;
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    } catch {
      return; // without storage, reloading could repeat forever
    }
    window.location.reload();
  }

  componentDidUpdate(previous: Props) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    // Plain links, because the router itself may be what failed
    return (
      <div role="alert" className="flex-1 min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
        <p className="font-mono text-sm font-semibold text-error mb-3">RUNTIME ERROR</p>
        <h1 className="text-3xl font-bold mb-3">
          {isMissingCode(error) ? 'This page could not load' : 'Something broke on this page'}
        </h1>
        <p className="text-text-secondary mb-8 max-w-md">
          {isMissingCode(error)
            ? 'Your connection may have dropped, or we have just updated the site. Reloading usually fixes it.'
            : 'It is our fault, not yours. Code you were writing is saved in this browser.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button onClick={() => window.location.reload()} className="btn btn-primary">Reload the page</button>
          <a href="/" className="btn btn-outline">Go home</a>
        </div>
      </div>
    );
  }
}
