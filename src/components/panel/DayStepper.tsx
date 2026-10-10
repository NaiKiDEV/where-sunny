import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { stopDay, type TripStop } from '../../core/trip/trip';
import { useAppStore } from '../../state/store';
import { useEscapeKey } from '../widgets/overlayHooks';

interface DayMove {
  label: string;
  targetDay: number;
  disabled: boolean;
}

interface DayStepperProps {
  stop: TripStop;
  dayCount: number;
  dayStopCount: number;
}

export function DayStepper({ stop, dayCount, dayStopCount }: DayStepperProps) {
  const moveTripStopToDay = useAppStore((s) => s.moveTripStopToDay);
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEscapeKey(open, () => setOpen(false));

  const day = stopDay(stop);
  const isLastDay = day === dayCount;
  const aloneOnLastDay = isLastDay && dayStopCount === 1;

  const moves: DayMove[] = [
    { label: 'Earlier day', targetDay: day - 1, disabled: day <= 1 },
    {
      label: isLastDay ? 'New day at the end' : 'Later day',
      targetDay: day + 1,
      disabled: aloneOnLastDay,
    },
    ...(isLastDay
      ? []
      : [
          {
            label: 'New day at the end',
            targetDay: dayCount + 1,
            disabled: false,
          },
        ]),
  ];

  useLayoutEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const trigger = triggerRef.current;
    if (!menu || !trigger) return;
    const { top, bottom } = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - bottom;
    setDropUp(spaceBelow < menu.offsetHeight && top > spaceBelow);
  }, [open]);

  const close = () => {
    setOpen(false);
    setDropUp(false);
  };

  return (
    <span className="trip-day-move">
      <button
        ref={triggerRef}
        type="button"
        className="trip-day-pill touch-target"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Day ${day} · move ${stop.place.name} to another day`}
        onClick={() => (open ? close() : setOpen(true))}
      >
        Day {day}
        <ChevronDown className="trip-day-pill-caret" size={13} aria-hidden />
      </button>
      {open && (
        <>
          <div className="menu-backdrop" onClick={close} />
          <div
            ref={menuRef}
            className={`menu-popover trip-day-menu${dropUp ? ' is-drop-up' : ''}`}
            role="menu"
          >
            <p className="menu-popover-title">Move to</p>
            {moves.map((move) => (
              <button
                key={move.label}
                type="button"
                role="menuitem"
                className="menu-item touch-target"
                disabled={move.disabled}
                onClick={() => {
                  moveTripStopToDay(stop.placeKey, move.targetDay);
                  close();
                }}
              >
                <span className="menu-item-label">{move.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </span>
  );
}
