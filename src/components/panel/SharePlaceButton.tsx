import { Check, Share2 } from 'lucide-react';
import type { Place } from '../../core/types';
import { encodePlace } from '../../core/share/placeShare';
import { useShareLink } from '../../hooks/useShareLink';
import { IconButton } from '../ui/IconButton';

export function SharePlaceButton({ place }: { place: Place }) {
  const { copied, share } = useShareLink();

  const sharePlace = () =>
    share(
      place.name,
      `${window.location.origin}${import.meta.env.BASE_URL}?place=${encodePlace(place)}`,
    );

  return (
    <IconButton
      icon={copied ? Check : Share2}
      label={copied ? 'Link copied' : 'Share this place'}
      onClick={sharePlace}
      size={20}
    />
  );
}
