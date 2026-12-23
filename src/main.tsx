import React, { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { I18nProvider } from './i18n/I18nContext.tsx';
// fonts of the alternative designs (the browser downloads only the one in use)
import '@fontsource-variable/geologica';
import '@fontsource-variable/onest';
import '@fontsource-variable/golos-text';
import '@fontsource-variable/unbounded';
import './design/overpass.css';
// sets <html data-design> from the saved choice before the first paint
import './design/design';
import './index.css';

declare global {
  interface Window {
    __APP_MOUNTED__?: boolean;
    /** the card «the app did not open» from index.html */
    __bootError?: (message?: string) => void;
  }
}

/** The last resort, when the whole app fails. An error in one section is caught by ModuleBoundary. */
class RootErrorBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  public state = { failed: false };
  declare props: Readonly<{ children: React.ReactNode }>;

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, errorInfo: React.ErrorInfo) {
    console.error('RootErrorBoundary caught an error:', error, errorInfo);
    window.__bootError?.(error instanceof Error ? error.message : String(error));
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (rootElement) {
  window.__APP_MOUNTED__ = true;
  createRoot(rootElement).render(
    <StrictMode>
      <RootErrorBoundary>
        <I18nProvider>
          <App />
        </I18nProvider>
      </RootErrorBoundary>
    </StrictMode>,
  );
}
