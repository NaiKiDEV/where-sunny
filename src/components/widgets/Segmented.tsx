import { useLayoutEffect, useRef } from 'react';
import { usePull } from '../ui/usePull';

interface SegmentedOption<T extends string> {
  id: T;
  label: string;
}

type SegmentedVariant = 'floating' | 'inset';

interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  variant?: SegmentedVariant;
}

const PULL_PX = 5;

function placeIndicator(group: HTMLElement, isResize = false) {
  const active = group.querySelector<HTMLElement>('.segmented-option.is-active');
  const width = active?.offsetWidth ?? 0;
  if (!active || width === 0) return;
  const next = `${active.offsetLeft}px ${width}px`;
  if (group.dataset.placed === next) return;
  if (isResize) delete group.dataset.placed;
  const isFirst = group.dataset.placed === undefined;
  group.style.setProperty('--segmented-x', `${active.offsetLeft}px`);
  group.style.setProperty('--segmented-width', `${width}px`);
  group.style.setProperty('--segmented-pull', String(PULL_PX / width));
  if (isFirst) void group.offsetWidth;
  group.dataset.placed = next;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  variant = 'floating',
}: SegmentedProps<T>) {
  const groupRef = useRef<HTMLDivElement>(null);
  const pull = usePull(options.findIndex((option) => option.id === value));

  useLayoutEffect(() => {
    if (groupRef.current) placeIndicator(groupRef.current);
  }, [value, options]);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group || typeof ResizeObserver === 'undefined') return;
    const sizes = new ResizeObserver(() => placeIndicator(group, true));
    sizes.observe(group);
    return () => sizes.disconnect();
  }, []);

  return (
    <div
      ref={groupRef}
      {...pull}
      role="radiogroup"
      aria-label={ariaLabel}
      className={`segmented${variant === 'inset' ? ' segmented--inset' : ''}`}
    >
      <span className="segmented-rail" aria-hidden>
        <span className="segmented-indicator">
          <span className="segmented-indicator-fill" />
        </span>
      </span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={option.id === value}
          className={`segmented-option touch-target${option.id === value ? ' is-active' : ''}`}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
