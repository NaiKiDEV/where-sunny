import {
  Banknote,
  BookUser,
  ChevronRight,
  CloudDownload,
  Contrast,
  Database,
  House,
  Info,
  MapPinned,
  Ruler,
  SunMedium,
  Thermometer,
} from 'lucide-react';
import { ANY_COMFORT_ID, COMFORT_PRESETS } from '../../core/scoring/score';
import type { Appearance } from '../../lib/appearance';
import { countryDisplayName, toDisplayTemp } from '../../lib/format';
import type { TempUnit, UnitSystem } from '../../lib/format';
import { formatRelativeTime } from '../../lib/pwa';
import { useAppStore } from '../../state/store';
import { Segmented } from '../widgets/Segmented';
import { ScreenHeader } from '../ui/ScreenHeader';
import { SectionLabel } from '../ui/SectionLabel';
import { SettingRow } from '../ui/SettingRow';
import { YouCurrencyPicker } from './YouCurrencyPicker';
import { YouDataSources } from './YouDataSources';
import { YouPassportPicker } from './YouPassportPicker';
import { YouWarmthPicker } from './YouWarmthPicker';

/** Appearance has no popover precedent - it is new in this screen (Phase 1). */
const APPEARANCE_OPTIONS: { id: Appearance; label: string }[] = [
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
  { id: 'auto', label: 'Auto' },
];

const UNIT_OPTIONS: { id: TempUnit; label: string }[] = [
  { id: 'c', label: '°C' },
  { id: 'f', label: '°F' },
];

const SYSTEM_OPTIONS: { id: UnitSystem; label: string }[] = [
  { id: 'metric', label: 'Metric' },
  { id: 'imperial', label: 'Imperial' },
];

function bannedCountValue(count: number): string {
  if (count === 0) return 'None hidden';
  return count === 1 ? '1 hidden' : `${count} hidden`;
}

/**
 * Settings' permanent home (v2 design node D1Aro, "B6 You") - a bottom-tab
 * screen. Passport, currency, warmth, and data sources each push their own
 * full surface (YouPassportPicker/YouCurrencyPicker/YouWarmthPicker/
 * YouDataSources) rather than reopening the old settings popover, which
 * unmounted the mobile drawer to dodge a vaul focus-trap bug - see
 * docs/V2-MIGRATION-STATE.md §4c.
 */
export function YouView() {
  const origin = useAppStore((s) => s.origin);
  const openSearch = useAppStore((s) => s.openSearch);
  const appearance = useAppStore((s) => s.appearance);
  const setAppearance = useAppStore((s) => s.setAppearance);
  const unit = useAppStore((s) => s.unit);
  const setUnit = useAppStore((s) => s.setUnit);
  const unitSystem = useAppStore((s) => s.unitSystem);
  const setUnitSystem = useAppStore((s) => s.setUnitSystem);
  const comfort = useAppStore((s) => s.comfort);
  const passportCountry = useAppStore((s) => s.passportCountry);
  const currency = useAppStore((s) => s.currency);
  const userBannedCountries = useAppStore((s) => s.userBannedCountries);
  const openBannedManager = useAppStore((s) => s.openBannedManager);
  const openScoreInfo = useAppStore((s) => s.openScoreInfo);
  const swUpdatedAt = useAppStore((s) => s.swUpdatedAt);
  const youDetail = useAppStore((s) => s.youDetail);
  const setYouDetail = useAppStore((s) => s.setYouDetail);

  const activeComfort =
    COMFORT_PRESETS.find(
      (p) => p.idealMin === comfort.idealMin && p.idealMax === comfort.idealMax,
    ) ?? COMFORT_PRESETS[1];
  const warmthValue =
    activeComfort.id === ANY_COMFORT_ID
      ? activeComfort.name
      : `${activeComfort.name}, ${Math.round(toDisplayTemp(activeComfort.idealMin, unit))}-${Math.round(toDisplayTemp(activeComfort.idealMax, unit))}°`;

  const passportValue = passportCountry
    ? (countryDisplayName({ countryCode: passportCountry }) ?? passportCountry)
    : 'Not set';

  // Null until the app has lived through an update since lib/pwa.ts's
  // listener was attached - see setSwUpdatedAt. No fallback text: absent
  // stays absent rather than reading as "just installed".
  const swUpdatedLabel = swUpdatedAt ? formatRelativeTime(swUpdatedAt) : null;

  // Each pushed surface returns here itself once picked (or via its own back
  // control) - see YouCurrencyPicker/YouPassportPicker/YouWarmthPicker/YouDataSources.
  const closeDetail = () => setYouDetail(null);
  if (youDetail === 'currency') return <YouCurrencyPicker onBack={closeDetail} />;
  if (youDetail === 'passport') return <YouPassportPicker onBack={closeDetail} />;
  if (youDetail === 'warmth') return <YouWarmthPicker onBack={closeDetail} />;
  if (youDetail === 'sources') return <YouDataSources onBack={closeDetail} />;

  return (
    <div className="you-view">
      <div className="you-header">
        <ScreenHeader title="You" />
      </div>

      <div className="you-home-wrap">
        <button type="button" className="you-home touch-target" onClick={() => openSearch('origin')}>
          <span className="you-home-icon">
            <House size={20} strokeWidth={2} aria-hidden />
          </span>
          <span className="you-home-body">
            <span className="you-home-kicker">Starting from</span>
            <span className="you-home-value">{origin?.label ?? 'Set location'}</span>
          </span>
          <ChevronRight className="you-home-chevron" size={18} aria-hidden />
        </button>
      </div>

      <section className="you-group" aria-label="How you like it">
        <SectionLabel text="How you like it" />
        <div className="you-group-card">
          <SettingRow
            icon={Contrast}
            label="Appearance"
            trailing={
              <Segmented
                options={APPEARANCE_OPTIONS}
                value={appearance}
                onChange={setAppearance}
                ariaLabel="Appearance"
                variant="inset"
              />
            }
          />
          <SettingRow
            icon={Thermometer}
            label="Temperature"
            trailing={
              <Segmented
                options={UNIT_OPTIONS}
                value={unit}
                onChange={setUnit}
                ariaLabel="Temperature unit"
                variant="inset"
              />
            }
          />
          <SettingRow
            icon={Ruler}
            label="Units"
            trailing={
              <Segmented
                options={SYSTEM_OPTIONS}
                value={unitSystem}
                onChange={setUnitSystem}
                ariaLabel="Measurement units"
                variant="inset"
              />
            }
          />
          <SettingRow
            icon={SunMedium}
            label="Warmth you enjoy"
            value={warmthValue}
            onClick={() => setYouDetail('warmth')}
          />
        </div>
      </section>

      <section className="you-group" aria-label="Travel profile">
        <SectionLabel text="Travel profile" />
        <div className="you-group-card">
          <SettingRow
            icon={BookUser}
            label="Passport"
            value={passportValue}
            onClick={() => setYouDetail('passport')}
          />
          <SettingRow
            icon={Banknote}
            label="Currency"
            value={currency}
            onClick={() => setYouDetail('currency')}
          />
          <SettingRow
            icon={MapPinned}
            label="Countries to skip"
            value={bannedCountValue(userBannedCountries.length)}
            onClick={openBannedManager}
          />
        </div>
      </section>

      <section className="you-group" aria-label="The app">
        <SectionLabel text="The app" />
        <div className="you-group-card">
          <SettingRow icon={Info} label="How the sun score works" onClick={openScoreInfo} />
          {/* lib/pwa.ts now records the moment a fresh worker actually took
              over (the `activated` statechange, not merely when an update
              check ran) - value is omitted entirely until that has happened
              at least once since the listener was attached. The design shows
              a chevron here too (node xhfzn), but there is no destination for
              it to open - no check-for-update action, no offline-status
              sheet - so it stays a plain, non-interactive row rather than a
              chevron promising a screen that does not exist. */}
          <SettingRow
            icon={CloudDownload}
            label="Works offline"
            value={swUpdatedLabel ? `Updated ${swUpdatedLabel}` : undefined}
          />
          <SettingRow
            icon={Database}
            label="Where the data comes from"
            onClick={() => setYouDetail('sources')}
          />
        </div>
      </section>
    </div>
  );
}
