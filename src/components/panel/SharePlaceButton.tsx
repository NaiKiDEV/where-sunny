import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import type { Place } from '../../core/types';
import { encodePlace } from '../../core/share/placeShare';
import { IconButton } from '../ui/IconButton';


export function SharePlaceButton({ place }: { place: Place }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = `${window.location.origin}${import.meta.env.BASE_URL}?place=${encodePlace(place)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: place.name, url });
        return;
      } catch {
        
      }
    }
    try {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      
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
