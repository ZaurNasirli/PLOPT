/**
 * An error in one section does not take the others down: a card with a way out appears in its place.
 * The same card tells when a section could not be loaded: a new version came out while the page was open,
 * or the connection was lost.
 */
import React from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useTranslation } from '../../i18n/I18nContext';

const NOT_LOADED = /dynamically imported module|importing a module script|unable to preload|chunkloaderror/i;

interface BoundaryProps {
  children: React.ReactNode;
  /** another page is opened: forget the error of the previous one */
  resetKey?: string;
  /** set for a window that lies over the page */
  onClose?: () => void;
  t: (key: string) => string;
}

class Boundary extends React.Component<BoundaryProps, { error: Error | null }> {
  public state: { error: Error | null } = { error: null };
  declare props: Readonly<BoundaryProps>;

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('A section failed:', error, info);
  }

  componentDidUpdate(before: BoundaryProps) {
    if (this.state.error && before.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    const { children, onClose, t } = this.props;
    if (!error) return children;
    // the browser remembers that a file did not load, only a fresh page asks for it again
    const notLoaded = NOT_LOADED.test(error.message);
    const card = (
      <div role="alert" className="relative w-full max-w-[460px] rounded-2xl border bg-card text-card-foreground p-6" onClick={e => e.stopPropagation()}>
        {onClose && (
          <button type="button" onClick={onClose} aria-label={t('btnClose')} title={t('btnClose')} className="absolute right-4 top-4 w-9 h-9 grid place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer">
            <X size={18} />
          </button>
        )}
        <h2 className="text-[20px] font-bold leading-tight pr-10">{t(notLoaded ? 'mbNotLoaded' : 'mbFailed')}</h2>
        <p className="mt-2 text-[14.5px] leading-snug">{t(notLoaded ? 'mbNotLoadedText' : 'mbFailedText')}</p>
        {!notLoaded && <code className="block mt-3 text-[12.5px] leading-snug text-muted-foreground break-words select-text">{error.message}</code>}
        <button
          type="button"
          onClick={() => (notLoaded ? window.location.reload() : this.setState({ error: null }))}
          className="mt-5 h-10 px-4 inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground text-[14.5px] font-bold cursor-pointer hover:bg-primary/90"
        >
          <RefreshCw size={16} />{t(notLoaded ? 'mbRefresh' : 'mbAgain')}
        </button>
      </div>
    );
    return onClose
      ? <div className="fixed inset-0 z-[3300] bg-black/45 grid place-items-center p-4" onClick={onClose}>{card}</div>
      : <div className="flex-1 min-w-0 h-full grid place-items-center p-6 bg-background">{card}</div>;
  }
}

export const ModuleBoundary: React.FC<Omit<BoundaryProps, 't'>> = props => {
  const { t } = useTranslation();
  return <Boundary {...props} t={t} />;
};
