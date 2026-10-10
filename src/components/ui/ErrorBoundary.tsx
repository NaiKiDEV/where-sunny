import { Component, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { ButtonPrimary } from './ButtonPrimary';
import { InsetNote } from './InsetNote';

const RELOAD_STAMP_KEY = 'where-sunny-stale-chunk-reload';
const RELOAD_COOLDOWN_MS = 60_000;
const CHUNK_ERROR_PATTERN =
  /dynamically imported module|importing a module script failed|unable to preload|loading chunk|loading css chunk/i;

export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === 'ChunkLoadError' || CHUNK_ERROR_PATTERN.test(error.message);
}

export function reloadOnceForStaleChunk(now: number = Date.now()): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_STAMP_KEY));
    if (Number.isFinite(last) && last > 0 && now - last < RELOAD_COOLDOWN_MS) return false;
    window.sessionStorage.setItem(RELOAD_STAMP_KEY, String(now));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

function reloadPage(): void {
  window.location.reload();
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    if (isChunkLoadError(error)) reloadOnceForStaleChunk();
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div role="alert">
        <InsetNote icon={RefreshCw}>
          Something didn't load - reload to get the latest version.
        </InsetNote>
        <ButtonPrimary icon={RefreshCw} label="Reload" onClick={reloadPage} fullWidth />
      </div>
    );
  }
}
