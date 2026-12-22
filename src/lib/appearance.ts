export type Theme = 'light' | 'dark';
export type Appearance = Theme | 'auto';

export const DARK_QUERY = '(prefers-color-scheme: dark)';

const THEME_COLOR: Record<Theme, string> = {
  light: '#f5b840',
  dark: '#16191f',
};

export function resolveAppearance(mode: Appearance): Theme {
  if (mode !== 'auto') return mode;
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

export function applyAppearance(mode: Appearance): void {
  const root = document.documentElement;
  if (mode === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', mode);

  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute('content', THEME_COLOR[resolveAppearance(mode)]);
}

export function watchSystemAppearance(getMode: () => Appearance): () => void {
  const query = window.matchMedia(DARK_QUERY);
  const onChange = () => {
    if (getMode() === 'auto') applyAppearance('auto');
  };
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
