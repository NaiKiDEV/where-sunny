import { ChevronLeft, ChevronRight, LocateFixed } from 'lucide-react';
import { ButtonGhost } from '../ui/ButtonGhost';
import { StatPair } from '../ui/StatPair';

interface DriveSheetPlaceholderProps {
  message: string;
  busy: boolean;
}

const STAT_LABELS = ['On arrival', 'Feels like', 'Sun sets'];

export function DriveSheetPlaceholder({ message, busy }: DriveSheetPlaceholderProps) {
  const bar = busy ? 'intrip-skeleton is-busy' : 'intrip-skeleton';

  return (
    <>
      <section className="intrip-next-stop" aria-label="Preparing the drive view">
        <div className="intrip-next-row">
          <div className="intrip-next-body">
            <p className="intrip-next-label">Next stop</p>
            <span className={`${bar} intrip-skeleton-name`} aria-hidden />
            <p className="intrip-next-eta" role="status">
              {message}
            </p>
          </div>
          {/* Fills the Score Seal's slot, so the row keeps its weight on the
              right and the card does not reflow when the real seal arrives. */}
          <span className={busy ? 'intrip-locating is-busy' : 'intrip-locating'} aria-hidden>
            <LocateFixed size={26} strokeWidth={2} />
          </span>
        </div>

        <div className="intrip-conditions">
          {STAT_LABELS.map((label) => (
            <StatPair
              key={label}
              className="intrip-stat"
              label={label}
              value={<span className={`${bar} intrip-skeleton-stat`} aria-hidden />}
            />
          ))}
        </div>
      </section>

      <section className="intrip-road-ahead" aria-hidden>
        <p className="intrip-section-label">Road ahead</p>
        <div className="intrip-road-flags">
          <span className={`${bar} intrip-skeleton-chip`} />
        </div>
      </section>

      {/* Disabled rather than absent: the row is part of the card's height, and
          a control that appears mid-drive is a control the driver has to
          re-find. */}
      <div className="intrip-nav">
        <ButtonGhost
          icon={ChevronLeft}
          label="Previous stop"
          size="compact"
          disabled
          className="intrip-nav-btn"
        />
        <ButtonGhost
          icon={ChevronRight}
          label="Skip to next stop"
          size="compact"
          disabled
          className="intrip-nav-btn"
        />
      </div>

      <div className="intrip-progress">
        <div className="intrip-progress-track" aria-hidden>
          <span className="intrip-progress-seg" />
          <span className="intrip-progress-seg" />
          <span className="intrip-progress-seg" />
        </div>
        <span className={`${bar} intrip-skeleton-text`} aria-hidden />
      </div>
    </>
  );
}
