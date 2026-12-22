import { DARK_QUERY, type Theme } from '../lib/appearance';
import { useAppStore } from '../state/store';
import { useMediaQuery } from './useMediaQuery';

export function useTheme(): Theme {
  const appearance = useAppStore((s) => s.appearance);
  const systemDark = useMediaQuery(DARK_QUERY);
  if (appearance !== 'auto') return appearance;
  return systemDark ? 'dark' : 'light';
}
