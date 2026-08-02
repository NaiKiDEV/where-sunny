import { useEffect, useState } from 'react';

/**
 * Whether the page is currently on screen. Background tabs and a backgrounded
 * PWA must not keep polling or animating the radar over the network.
 */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);
  return visible;
}
