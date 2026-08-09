import type { LucideIcon } from 'lucide-react';
import { ButtonGhost } from './ButtonGhost';
import { ButtonPrimary } from './ButtonPrimary';
import { CompareBarRow } from './CompareBarRow';
import { SunBar } from './SunBar';

export interface SuggestionCardProps {
  /** Glyph for the kind row, e.g. Sun / CarFront / Compass. */
  kindIcon: LucideIcon;
  /** Kind name, e.g. "Sunniest overall". Upper-cased by CSS. */
  kindLabel: string;
  name: string;
  /** e.g. "Cádiz · Tarifa · Ronda · Nerja · Málaga". */
  stops: string;
  /** One score per day, in order. Length drives the bar count. */
  days: number[];
  /**
   * This offer's average sun score - paired with `homeScore` to draw the
   * "+N vs staying home" comparison. The code has called that number "the
   * app's spine" and "the largest thing on the card" (v1); the v2 card had
   * no slot for it and it shrank to a stats-line caption
   * (docs/V2-MIGRATION-STATE.md §4b). This restores it as its own row,
   * through CompareBarRow rather than a straight revert to the v1 giant
   * amber figure.
   */
  score: number;
  /**
   * Home's average score over the same dates, for the comparison pair.
   * Omitted when there is no meaningful comparison to draw - no home score
   * yet, or this offer already IS staying home - and the card then renders
   * without it rather than plotting a baseline against itself.
   */
  homeScore?: number;
  /** e.g. "5 days · 21 h drive · 87 avg". Caller formats it, hedging included. */
  stats: string;
  /** Footer button text, e.g. "Preview" or "Use this". */
  actionLabel: string;
  onAction?: () => void;
  /**
   * The design's recommended cards commit their action - a filled button, not
   * an outline one - so the offer you are being pushed towards is the one that
   * looks clickable. Defaults to ghost.
   */
  actionVariant?: 'ghost' | 'primary';
  /** Leading glyph on the action. Required by ButtonPrimary, optional on ghost. */
  actionIcon?: LucideIcon;
  /** The recommended card gets the warmer surface. */
  highlighted?: boolean;
  className?: string;
}

/**
 * One solver offer, as a card (v2 design node wMLJh, "Suggestion Card").
 *
 * The three kinds - sunniest overall, least driving, the bold one - are
 * distinct offers, not ranks, so this only renders what it is given: no
 * reordering or re-scoring, and no styling beyond the caller's own
 * `highlighted` flag.
 *
 * The design draws six Sun Bar slots and disables the ones an instance does
 * not need (2-5 enabled across the six real instances) - a canvas stand-in
 * for a variable-length list, so this maps `days` instead of reproducing six
 * slots. Same idiom as TripCard's profile row.
 *
 * The design's `wMLJh` node has no slot at all for "+N vs staying home" - it
 * folds into the caller-formatted `stats` caption instead. `score`/
 * `homeScore` reinstate it as its own row via CompareBarRow (already wired
 * into HomeAnchor and ConsensusBlock), so the comparison draws as two bars
 * rather than v1's single large amber figure.
 *
 * Not a button itself - it is a static summary with one action inside, so
 * hover/press feedback lives entirely on that action, never on the card.
 */
export function SuggestionCard({
  kindIcon: KindIcon,
  kindLabel,
  name,
  stops,
  days,
  score,
  homeScore,
  stats,
  actionLabel,
  onAction,
  actionVariant = 'ghost',
  actionIcon,
  highlighted = false,
  className,
}: SuggestionCardProps) {
  const classes = ['suggestion-offer-card', highlighted && 'is-highlighted', className]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      <div className="suggestion-offer-kind">
        <KindIcon size={14} strokeWidth={2} aria-hidden className="suggestion-offer-kind-icon" />
        <span className="suggestion-offer-kind-label">{kindLabel}</span>
      </div>

      <p className="suggestion-offer-name">{name}</p>
      <p className="suggestion-offer-stops">{stops}</p>

      {/* The spine, restored: positioned right after identity (kind/name/
          stops) and ahead of the day-by-day detail below, same order
          HomeAnchor uses for its own identity -> verdict -> proof sequence.
          Omitted by the caller (undefined homeScore) rather than plotting a
          baseline against itself for the "staying put" offer. */}
      {homeScore !== undefined && (
        <div className="suggestion-offer-compare">
          <CompareBarRow label="Home" score={homeScore} />
          <CompareBarRow label="This trip" score={score} />
        </div>
      )}

      {days.length > 0 && (
        <div
          className="suggestion-offer-profile"
          role="img"
          aria-label={`Sun score by day: ${days.join(', ')}`}
        >
          {days.map((dayScore, index) => (
            <SunBar
              // Days are a positional series with no identity of their own,
              // so the index is the honest key here - same call as TripCard.
              key={index}
              score={dayScore}
              trackHeight={22}
              radius="sm"
              className="suggestion-offer-bar"
            />
          ))}
        </div>
      )}

      <div className="suggestion-offer-footer">
        <p className="suggestion-offer-stats">{stats}</p>
        {actionVariant === 'primary' && actionIcon ? (
          <ButtonPrimary
            icon={actionIcon}
            label={actionLabel}
            onClick={onAction}
            className="suggestion-offer-action"
          />
        ) : (
          <ButtonGhost
            label={actionLabel}
            icon={actionIcon}
            size="compact"
            onClick={onAction}
            className="suggestion-offer-action"
          />
        )}
      </div>
    </div>
  );
}
