import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { SCORE_FACTORS } from '../../core/scoring/model';
import { SCORE_PART_META } from '../panel/scoreParts';
import { useAppStore } from '../../state/store';
import { useEscapeKey, useFocusTrap } from './overlayHooks';
import { Scrollbar } from '../ui/Scrollbar';

const MAX_INFLUENCE = Math.max(
  ...SCORE_FACTORS.map((factor) => factor.influence),
);

export function ScoreInfoSheet() {
  const isOpen = useAppStore((s) => s.scoreInfoOpen);
  const close = useAppStore((s) => s.closeScoreInfo);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEscapeKey(isOpen, close);
  useFocusTrap(isOpen, sheetRef);

  if (!isOpen) return null;

  return createPortal(
    <div className="score-info-backdrop" onClick={close}>
      <div
        ref={sheetRef}
        className="score-info-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="How the sun score works"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="score-info-head">
          <h2 className="score-info-title">How the sun score works</h2>
          <button
            type="button"
            className="score-info-close touch-target"
            aria-label="Close"
            onClick={close}
          >
            <X size={18} strokeWidth={2} aria-hidden />
          </button>
        </header>

        <div className="score-info-scroll">
          <p className="score-info-lede">
            Each place gets a score from 0 to 100 for each day, based on the forecast.
          </p>

          <ol className="score-info-factors">
            {SCORE_FACTORS.map((factor) => {
              const meta = SCORE_PART_META[factor.id];
              const isBoost = factor.direction === 'boost';
              const width = Math.round((factor.influence / MAX_INFLUENCE) * 100);
              return (
                <li key={factor.id} className="score-info-factor">
                  <span className="score-info-factor-icon" aria-hidden>
                    <meta.Icon size={18} strokeWidth={2} />
                  </span>
                  <div className="score-info-factor-body">
                    <div className="score-info-factor-head">
                      <span className="score-info-factor-label">
                        {meta.label}
                      </span>
                      <span
                        className={`score-info-factor-tag${isBoost ? '' : ' is-penalty'}`}
                      >
                        up to{' '}
                        {isBoost ? '+' : '-'}
                        {factor.influence}
                      </span>
                    </div>
                    <span className="breakdown-track score-info-factor-track">
                      <span
                        className={`breakdown-bar ${meta.barClass}`}
                        style={{ width: `${width}%` }}
                      />
                    </span>
                    <p className="score-info-factor-blurb">{factor.blurb}</p>
                  </div>
                </li>
              );
            })}
          </ol>

          <section className="score-info-note">
            <p className="score-info-note-title">How it adds up</p>
            <p>
              Sunshine and warmth add points. Rain, wind and cloud take them away.
              Full sun at an ideal temperature scores 100.
            </p>
          </section>

          <section className="score-info-note">
            <p className="score-info-note-title">Your temperature</p>
            <p>
              Set your comfortable temperature in the You tab. Choose "Any temp" to
              rank by sun only.
            </p>
          </section>

          <p className="score-info-source">
            Forecasts come from Open-Meteo. Missing readings don't affect the score.
          </p>
        </div>
        <Scrollbar />
      </div>
    </div>,
    document.body,
  );
}
