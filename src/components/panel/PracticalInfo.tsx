import { useQuery } from '@tanstack/react-query';
import { BookOpen, Car, Clock3, Coins, PhoneCall, Plug, Stamp, type LucideIcon } from 'lucide-react';
import { useCallback, useSyncExternalStore, type ReactNode } from 'react';
import { codeOf } from '../../core/bannedCountries';
import {
  factsToShow,
  fetchCountryFacts,
  homeCountryCode,
} from '../../core/practical/countryFacts';
import { destinationCurrency, formatRate } from '../../core/practical/currency';
import {
  loadVisaSummary,
  visaForDestination,
  visaLabel,
} from '../../core/practical/visa';
import type { Place } from '../../core/types';
import { useExchangeRate } from '../../hooks/useExchangeRate';
import { useAppStore } from '../../state/store';
import { TopicHead } from '../ui/TopicHead';

const CLOCK_TICK_MS = 30_000;

export interface PracticalInfoProps {
  place: Place;
  timezone?: string;
}

function formatZonedTime(
  now: Date,
  timeZone: string | undefined,
): string | null {
  if (!timeZone) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
    }).format(now);
  } catch {
    return null;
  }
}

function zoneOffsetMinutes(now: Date, timeZone: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(now);
    const get = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value ?? NaN);
    const wallClockUtc = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      get('hour') % 24,
      get('minute'),
    );
    if (Number.isNaN(wallClockUtc)) return null;
    const nowToMinute = Math.floor(now.getTime() / 60_000) * 60_000;
    return Math.round((wallClockUtc - nowToMinute) / 60_000);
  } catch {
    return null;
  }
}

function offsetDeltaLabel(
  now: Date,
  timeZone: string | undefined,
): string | null {
  if (!timeZone) return null;
  const destination = zoneOffsetMinutes(now, timeZone);
  if (destination === null) return null;
  const deltaMinutes = destination - -now.getTimezoneOffset();
  if (deltaMinutes === 0) return null;
  const hours = Math.abs(deltaMinutes) / 60;
  const magnitude = Number.isInteger(hours)
    ? String(hours)
    : hours.toFixed(2).replace(/0+$/, '');
  return `${magnitude} h ${deltaMinutes > 0 ? 'ahead' : 'behind'}`;
}

function useZonedTime(timeZone: string | undefined): string | null {
  const subscribe = useCallback((onChange: () => void) => {
    const interval = setInterval(onChange, CLOCK_TICK_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onChange();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  return useSyncExternalStore(subscribe, () =>
    formatZonedTime(new Date(), timeZone),
  );
}

function PracticalRow({
  icon: Icon,
  label,
  value,
  hint,
  note,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  hint?: string;
  note?: string;
}) {
  return (
    <div className="practical-item">
      <Icon size={14} strokeWidth={2} aria-hidden />
      <span className="practical-label">{label}</span>
      <span className="practical-value">
        {value}
        {hint && <span className="practical-hint"> ({hint})</span>}
        {note && <span className="practical-note">{note}</span>}
      </span>
    </div>
  );
}

export function PracticalInfo({ place, timezone }: PracticalInfoProps) {
  const userCurrency = useAppStore((s) => s.currency);
  const origin = useAppStore((s) => s.origin);
  const passportCountry = useAppStore((s) => s.passportCountry);
  const destCode = codeOf(place);
  const placeCurrency = destinationCurrency(destCode);
  const { rate } = useExchangeRate(userCurrency, placeCurrency);
  const localTime = useZonedTime(timezone);
  const offsetLabel = offsetDeltaLabel(new Date(), timezone);
  const homeCode = homeCountryCode(origin);

  const factsQuery = useQuery({
    queryKey: ['country-facts'],
    queryFn: () => fetchCountryFacts(),
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const factsMap = factsQuery.data;
  const facts = factsMap
    ? factsToShow(
        { code: destCode, facts: factsMap[destCode] ?? null },
        {
          code: homeCode,
          facts: homeCode ? (factsMap[homeCode] ?? null) : null,
        },
      )
    : null;

  const visaEnabled =
    passportCountry !== null && destCode !== '' && destCode !== passportCountry;
  const visaQuery = useQuery({
    queryKey: ['visa-summary', passportCountry],
    enabled: visaEnabled,
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: () => loadVisaSummary(passportCountry!),
  });
  const visaSummary = visaEnabled ? (visaQuery.data ?? null) : null;
  const visa =
    visaSummary && passportCountry
      ? visaForDestination(visaSummary, passportCountry, destCode)
      : null;

  const showTime = localTime !== null && offsetLabel !== null;

  const items: ReactNode[] = [];
  if (showTime) {
    items.push(
      <PracticalRow
        key="time"
        icon={Clock3}
        label="Local time"
        value={localTime}
        hint={offsetLabel ?? undefined}
      />,
    );
  }
  if (rate !== null) {
    items.push(
      <PracticalRow
        key="rate"
        icon={Coins}
        label="Exchange"
        value={`1 ${rate.base} ≈ ${formatRate(rate.rate)} ${rate.quote}`}
      />,
    );
  }
  if (facts?.plugs) {
    items.push(
      <PracticalRow
        key="plugs"
        icon={Plug}
        label="Sockets"
        value={`Type ${facts.plugs.types.join(' · ')} · ${facts.plugs.voltage} V`}
      />,
    );
  }
  if (facts?.drive) {
    items.push(
      <PracticalRow key="drive" icon={Car} label="Driving" value={`On the ${facts.drive}`} />,
    );
  }
  if (facts) {
    items.push(
      <PracticalRow
        key="emergency"
        icon={PhoneCall}
        label="Emergency"
        value={facts.emergency.join(' · ')}
      />,
    );
  }
  if (visa && visaSummary) {
    items.push(
      <PracticalRow
        key="visa"
        icon={Stamp}
        label="Passport"
        value={visaLabel(visa)}
        note={`Check official sources. Data from ${visaSummary.generated.slice(0, 4)}`}
      />,
    );
  }

  if (items.length === 0) return null;

  return (
    <section className="topic" aria-label="Good to know">
      <TopicHead icon={BookOpen} title="Good to know" />
      <div className="practical-info">{items}</div>
    </section>
  );
}
