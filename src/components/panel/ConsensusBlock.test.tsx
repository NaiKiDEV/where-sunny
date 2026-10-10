// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { DayConsensus } from '../../core/scoring/consensus';
import { ConsensusBlock } from './ConsensusBlock';

afterEach(cleanup);

function consensusOf(overrides: Partial<DayConsensus>): DayConsensus {
  return {
    date: '2026-07-11',
    scores: [
      { model: 'ecmwf', label: 'ECMWF', score: 88 },
      { model: 'gfs', label: 'GFS', score: 85 },
      { model: 'icon', label: 'ICON', score: 90 },
    ],
    min: 85,
    max: 90,
    spread: 5,
    level: 'high',
    modelCount: 3,
    ...overrides,
  };
}

describe('ConsensusBlock', () => {
  it('renders "X of Y models agree" for high agreement', () => {
    render(<ConsensusBlock consensus={consensusOf({ level: 'high' })} isLoading={false} />);

    expect(screen.getByText('3 of 3 models agree')).toBeTruthy();
  });

  it('renders the count even when fewer models voted for this date than were fetched', () => {
    const consensus = consensusOf({
      scores: [
        { model: 'ecmwf', label: 'ECMWF', score: 88 },
        { model: 'gfs', label: 'GFS', score: 85 },
      ],
      modelCount: 3,
      level: 'high',
    });

    render(<ConsensusBlock consensus={consensus} isLoading={false} />);

    expect(screen.getByText('2 of 3 models agree')).toBeTruthy();
  });

  it('uses "disagree" for low agreement and keeps the existing hint wording', () => {
    render(
      <ConsensusBlock
        consensus={consensusOf({ level: 'low', min: 40, max: 90, spread: 50 })}
        isLoading={false}
      />,
    );

    expect(screen.getByText('3 of 3 models disagree')).toBeTruthy();
    expect(
      screen.getByText('Forecasts genuinely conflict here - treat any single one with caution.'),
    ).toBeTruthy();
  });

  it('uses a hyphenated aside for medium agreement, never an em dash', () => {
    render(
      <ConsensusBlock
        consensus={consensusOf({ level: 'medium', min: 70, max: 88, spread: 18 })}
        isLoading={false}
      />,
    );

    expect(screen.getByText('3 of 3 models - some spread')).toBeTruthy();
  });

  it('shows the quiet loading line while loading', () => {
    render(<ConsensusBlock consensus={undefined} isLoading />);

    expect(screen.getByText('Checking forecast models...')).toBeTruthy();
  });

  it('renders nothing for fewer than two model scores', () => {
    const { container } = render(
      <ConsensusBlock consensus={consensusOf({ scores: [consensusOf({}).scores[0]] })} isLoading={false} />,
    );

    expect(container.firstChild).toBeNull();
  });
});
