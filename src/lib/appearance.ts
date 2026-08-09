export type Appearance = 'light' | 'dark' | 'auto';

const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Browser chrome colour per resolved mode. Light keeps the amber the app has
 * always shipped; dark has to track --color-surface, or the status bar reads as
 * a bright seam sitting above a dark app.
 */
const THEME_COLOR: Record<'light' | 'dark', string> = {
  light: '#f5b840',
  dark: '#16191f',
};

/** What Auto actually resolves to right now. */
export function resolveAppearance(mode: Appearance): 'light' | 'dark' {
  if (mode !== 'auto') return mode;
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

export function applyAppearance(mode: Appearance): void {
  const root = document.documentElement;
  // Auto leaves the attribute off entirely rather than writing data-theme="auto":
  // the stylesheet covers that case with :root:not([data-theme='light']) inside a
  // prefers-color-scheme block, and an "auto" value would match neither selector.
  if (mode === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', mode);

  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', THEME_COLOR[resolveAppearance(mode)]);
}

/**
 * Keeps the browser chrome in step with the OS while Appearance is Auto. The
 * CSS switches on its own through the media query - only the meta tag needs
 * telling, so this does nothing unless the user is actually on Auto.
 */
export function watchSystemAppearance(getMode: () => Appearance): () => void {
  const query = window.matchMedia(DARK_QUERY);
  const onChange = () => {
    if (getMode() === 'auto') applyAppearance('auto');
  };
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
