import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import type { Place } from '../../core/types';
import { encodePlace } from '../../core/share/placeShare';
import { IconButton } from '../ui/IconButton';

/**
 * Share a single place as a `?place=` deep link. Uses the native share sheet
 * when available and falls back to copying the URL to the clipboard - mirrors
 * the trip Share button UX (ShareTripButton in TripsView).
 *
 * Icon-only, as the design's Detail Nav draws it (node piDWg, a `share-2`
 * Icon Button beside the star). With no label to change, the copied-to-
 * clipboard confirmation is a glyph swap plus the accessible name, since that
 * fallback path gives no system UI of its own to confirm it worked.
 */
export function SharePlaceButton({ place }: { place: Place }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = `${window.location.origin}${import.meta.env.BASE_URL}?place=${encodePlace(place)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: place.name, url });
        return;
      } catch {
        // user dismissed the share sheet - fall through to copy
      }
    }
    try {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked (e.g. insecure context) - nothing more we can do
    }
  };

  return (
    <IconButton
      icon={copied ? Check : Share2}
      label={copied ? 'Link copied' : 'Share this place'}
      onClick={share}
      size={20}
    />
  );
}
