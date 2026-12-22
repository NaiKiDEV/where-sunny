import type { ReactNode } from 'react';
import {
  CalendarOff,
  Car,
  CarFront,
  Check,
  ChevronLeft,
  CloudOff,
  CloudSun,
  Compass,
  House,
  MapPinOff,
  Sun,
  type LucideIcon,
} from 'lucide-react';
import type {
  DeclineReason,
  SolverParams,
  SolverResult,
  Suggestion,
  SuggestionKind,
  TripShape,
} from '../../core/trip/solver';
import { formatDistance, formatDriveTime, type UnitSystem } from '../../lib/format';
import { Segmented } from '../widgets/Segmented';
import { SelectMenu, type SelectOption } from '../widgets/SelectMenu';
import { ButtonGhost } from '../ui/ButtonGhost';
import { ButtonPrimary } from '../ui/ButtonPrimary';
import { PanelFooter } from '../ui/PanelFooter';
import { ScreenHeader } from '../ui/ScreenHeader';
import { SectionLabel } from '../ui/SectionLabel';
import { SuggestionCard, type SuggestionCardProps } from '../ui/SuggestionCard';
import { suggestionName } from './tripSuggestionName';

type DriveId = '60' | '120' | '180' | '240' | '360' | '480';

const DRIVE_OPTIONS: SelectOption<DriveId>[] = [
  { id: '60', label: '1 h' },
  { id: '120', label: '2 h' },
  { id: '180', label: '3 h' },
  { id: '240', label: '4 h' },
  { id: '360', label: '6 h' },
  { id: '480', label: '8 h' },
];

const SHAPE_OPTIONS: { id: TripShape; label: string }[] = [
  { id: 'one-way', label: 'One-way' },
  { id: 'loop', label: 'Round trip' },
];

type PaceId = 'settle' | 'move';

const SETTLE_IN_NIGHTS = 2;
const KEEP_MOVING_NIGHTS = 1;

const PACE_OPTIONS: { id: PaceId; label: string }[] = [
  { id: 'settle', label: 'Settle in' },
  { id: 'move', label: 'Keep moving' },
];

function driveOptionId(minutes: number): DriveId {
  return DRIVE_OPTIONS.reduce((best, option) =>
    Math.abs(Number(option.id) - minutes) < Math.abs(Number(best.id) - minutes) ? option : best,
  ).id;
}

interface DeclineCopy {
  Icon: LucideIcon;
  title: string;
  body: string;
}

function declineCopy(
  reason: DeclineReason,
  stayingHomeAvg: number | null,
  params: SolverParams,
  keepsStops: boolean,
): DeclineCopy {
  const limit = formatDriveTime(params.maxDriveMinutesPerDay);
  switch (reason) {
    case 'not-worth-leaving':
      return {
        Icon: House,
        title: 'Stay home this time',
        body:
          (stayingHomeAvg === null
            ? ''
            : `Home averages ${Math.round(stayingHomeAvg)} over these dates. `) +
          `Nothing within ${limit} of driving a day is clearly sunnier.`,
      };
    case 'below-floor':
      return {
        Icon: CloudSun,
        title: 'No good trip for these dates',
        body:
          `Everywhere within ${limit} of driving a day has grey days. ` +
          'Try other dates or a longer daily drive.',
      };
    case 'no-reachable-places':
      if (keepsStops) {
        return {
          Icon: MapPinOff,
          title: 'Your stops need more room',
          body:
            `The stops you already have don't fit these dates at ${limit} of driving a day. ` +
            'Add days, allow a longer drive or pick Keep moving.',
        };
      }
      return {
        Icon: MapPinOff,
        title: 'Nothing in range',
        body:
          `No place is within ${limit} of driving a day` +
          `${params.shape === 'loop' ? ', counting the drive home' : ''}. ` +
          'Allow a longer drive or widen your travel range.',
      };
    case 'no-data':
      return {
        Icon: CalendarOff,
        title: 'No forecast for these dates yet',
        body: 'Pick earlier dates, or check back closer to the time.',
      };
  }
}

interface ParameterControlsProps {
  params: SolverParams;
  onParamsChange: (next: Partial<SolverParams>) => void;
  dateControl?: ReactNode;
}

function ParameterControls({ params, onParamsChange, dateControl }: ParameterControlsProps) {
  return (
    <section className='trip-suggest-controls' aria-label='Trip preferences'>
      {dateControl && (
        <div className='trip-suggest-row trip-suggest-dates'>
          <span className='trip-suggest-label'>Dates</span>
          {dateControl}
        </div>
      )}
      <div className='trip-suggest-row'>
        <span className='trip-suggest-label'>Max drive a day</span>
        <SelectMenu
          options={DRIVE_OPTIONS}
          value={driveOptionId(params.maxDriveMinutesPerDay)}
          onChange={(id) => onParamsChange({ maxDriveMinutesPerDay: Number(id) })}
          ariaLabel='Max drive a day'
          Icon={Car}
          variant='inset'
        />
      </div>
      <div className='trip-suggest-row'>
        <span className='trip-suggest-label'>Route</span>
        <Segmented
          options={SHAPE_OPTIONS}
          value={params.shape}
          onChange={(shape) => onParamsChange({ shape })}
          ariaLabel='Route'
          variant='inset'
        />
      </div>
      <div className='trip-suggest-row'>
        <span className='trip-suggest-label'>Pace</span>
        <Segmented
          options={PACE_OPTIONS}
          value={params.minNights >= SETTLE_IN_NIGHTS ? 'settle' : 'move'}
          onChange={(id) =>
            onParamsChange({ minNights: id === 'settle' ? SETTLE_IN_NIGHTS : KEEP_MOVING_NIGHTS })
          }
          ariaLabel='Pace'
          variant='inset'
        />
      </div>
      <p className='trip-suggest-hint'>
        Settle in stays at least two nights in each place. Keep moving allows single nights.
      </p>
    </section>
  );
}

const KIND_ICON: Record<SuggestionKind, LucideIcon> = {
  'best-sun': Sun,
  'least-driving': CarFront,
  'go-further': Compass,
};

const KIND_LABEL: Record<SuggestionKind, string> = {
  'best-sun': 'Most sun',
  'least-driving': 'Less driving',
  'go-further': 'Longer drive',
};

function dayCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'day' : 'days'}`;
}

function suggestionCardProps(
  suggestion: Suggestion,
  stayingHomeAvg: number | null,
  unitSystem: UnitSystem,
  highlighted: boolean,
): SuggestionCardProps {
  const { stops } = suggestion;
  const avg = Math.round(suggestion.avgScore);
  const dayCount = stops.reduce((sum, stop) => sum + stop.nights, 0);

  const stats =
    stops.length === 0
      ? `${avg} avg`
      : `${dayCountLabel(dayCount)} · about ${formatDriveTime(suggestion.totalEstimatedMinutes)} · ` +
        formatDistance(suggestion.totalEstimatedKm, unitSystem);

  const homeScore =
    stayingHomeAvg === null || stops.length === 0 ? undefined : Math.round(stayingHomeAvg);

  return {
    kindIcon: KIND_ICON[suggestion.kind],
    kindLabel: KIND_LABEL[suggestion.kind],
    name: suggestionName(stops),
    stops: stops
      .map((stop) => stop.nights > 1 ? `${stop.place.name} ${dayCountLabel(stop.nights)}` : stop.place.name)
      .join(' · '),
    days: stops.flatMap((stop) => Array(stop.nights).fill(Math.round(stop.avgScore))),
    score: avg,
    homeScore,
    stats,
    highlighted,
  };
}

interface AnswerProps {
  result: SolverResult | null;
  isLoading: boolean;
  onRetry?: () => void;
  params: SolverParams;
  keepsStops: boolean;
  unitSystem: UnitSystem;
  shownKind: SuggestionKind | null;
  isMapCovered: boolean;
  onShow: (suggestion: Suggestion) => void;
  onUse: (suggestion: Suggestion) => void;
}

function Answer({
  result,
  isLoading,
  onRetry,
  params,
  keepsStops,
  unitSystem,
  shownKind,
  isMapCovered,
  onShow,
  onUse,
}: AnswerProps) {
  if (onRetry) {
    return (
      <div className='trip-suggest-decline' role='alert'>
        <p className='trip-suggest-decline-title'>
          <CloudOff size={16} strokeWidth={2} aria-hidden /> Couldn't load forecasts
        </p>
        <p className='trip-suggest-decline-body'>
          Check your connection. If you just tried several places, wait a minute first: the forecast
          service limits how many it answers.
        </p>
        <ButtonGhost label='Try again' size='compact' onClick={onRetry} />
      </div>
    );
  }

  if (result === null) {
    return (
      <p className='trip-suggest-status' role='status'>
        {isLoading
          ? 'Finding the sunniest route...'
          : 'Set a starting point and travel dates to get suggestions.'}
      </p>
    );
  }

  if (result.suggestions.length === 0) {
    const { Icon, title, body } = declineCopy(
      result.declineReason ?? 'below-floor',
      result.stayingHomeAvg,
      params,
      keepsStops,
    );
    return (
      <div className='trip-suggest-decline' role='status'>
        <p className='trip-suggest-decline-title'>
          <Icon size={16} strokeWidth={2} aria-hidden /> {title}
        </p>
        <p className='trip-suggest-decline-body'>{body}</p>
      </div>
    );
  }

  const [headline, ...alternatives] = result.suggestions;
  const shown = result.suggestions.find((suggestion) => suggestion.kind === shownKind);
  const card = (suggestion: Suggestion, highlighted: boolean) => (
    <SuggestionCard
      {...suggestionCardProps(suggestion, result.stayingHomeAvg, unitSystem, highlighted)}
      selected={suggestion.kind === shownKind}
      mapLabel={suggestion.kind === shownKind && !isMapCovered ? 'On the map' : 'Show on map'}
      onShowOnMap={suggestion.stops.length > 0 ? () => onShow(suggestion) : undefined}
    />
  );
  return (
    <>
      {card(headline, true)}
      {alternatives.length > 0 && (
        <section className='trip-suggest-alts' aria-label='Other options'>
          <SectionLabel text='Other options' />
          <ul className='trip-suggest-alt-list'>
            {alternatives.map((suggestion) => (
              <li key={suggestion.kind}>{card(suggestion, false)}</li>
            ))}
          </ul>
        </section>
      )}
      <p className='trip-suggest-note'>
        Drive times are estimates. Ferries and mountain roads can take longer.
      </p>
      {shown && (
        <PanelFooter>
          <ButtonPrimary icon={Check} label='Use this trip' onClick={() => onUse(shown)} />
        </PanelFooter>
      )}
    </>
  );
}

interface TripSuggestionsProps {
  params: SolverParams;
  onParamsChange: (next: Partial<SolverParams>) => void;
  result: SolverResult | null;
  isLoading: boolean;
  onRetry?: () => void;
  headerSub: string;
  seedTripName: string | null;
  keepsStops: boolean;
  unitSystem: UnitSystem;
  dateControl?: ReactNode;
  shownKind: SuggestionKind | null;
  isMapCovered: boolean;
  onShow: (suggestion: Suggestion) => void;
  onUse: (suggestion: Suggestion) => void;
  onBack: () => void;
}

export function TripSuggestions({
  params,
  onParamsChange,
  result,
  isLoading,
  onRetry,
  headerSub,
  seedTripName,
  keepsStops,
  unitSystem,
  dateControl,
  shownKind,
  isMapCovered,
  onShow,
  onUse,
  onBack,
}: TripSuggestionsProps) {
  return (
    <div className='trip-suggestions'>
      <header className='panel-sticky-header'>
        <div className='panel-title-row'>
          <button type='button' className='back-button' onClick={onBack} aria-label='Back'>
            <ChevronLeft size={18} aria-hidden />
          </button>
          <ScreenHeader
            title={seedTripName === null ? 'Suggest a trip' : keepsStops ? 'Suggest more stops' : 'Suggest stops'}
            sub={headerSub}
            className='trip-suggest-header-block'
          />
        </div>
      </header>

      <p className='trip-suggest-lead'>
        {seedTripName === null
          ? 'Pick your dates and how far you want to drive in a day.'
          : `Keeps the stops already in ${seedTripName} and plans the empty days.`}
      </p>

      <ParameterControls
        params={params}
        onParamsChange={onParamsChange}
        dateControl={dateControl}
      />

      <Answer
        result={result}
        isLoading={isLoading}
        onRetry={onRetry}
        params={params}
        keepsStops={keepsStops}
        unitSystem={unitSystem}
        shownKind={shownKind}
        isMapCovered={isMapCovered}
        onShow={onShow}
        onUse={onUse}
      />
    </div>
  );
}
