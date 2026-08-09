// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Place, ScoredDay, ScoredPlace } from '../../core/types';
import { HomeAnchor } from './HomeAnchor';

afterEach(cleanup);

function day(score: number): ScoredDay {
  return {
    date: '2026-08-10',
    sunshineDuration: 30000,
    daylightDuration: 50000,
    cloudCoverMean: 10,
    precipProbMax: 0,
    tempMax: 24,
    tempMin: 14,
    weatherCode: 0,
    score,
  };
}

function place(key: string, name: string): Place {
  return {
    key,
    kind: key === 'home' ? 'home' : 'city',
    name,
    country: 'Lithuania',
    countryCode: 'LT',
    population: 500000,
    lat: 54.7,
    lon: 25.3,
  };
}

function scoredPlace(key: string, name: string, score: number): ScoredPlace {
  const d = day(score);
  return { place: place(key, name), distanceKm: key === 'home' ? 0 : 12, days: [d], windowDays: [d], best: d, score };
}

describe('HomeAnchor - quiet treatment (design node LCFwk, "Home Verdict")', () => {
  it('states the score as a plain, uncoloured number - no score-badge pill', () => {
    const home = scoredPlace('home', 'Vilnius', 41);
    const { container } = render(<HomeAnchor home={home} best={null} />);

    expect(container.querySelector('.score-badge')).toBeNull();
    const score = container.querySelector('.home-anchor-score');
    expect(score?.textContent).toBe('41');
    // No inline background/color - the old score-coded pill set both via style.
    expect(score?.getAttribute('style')).toBeNull();
  });

  it('names the place and shows the house icon', () => {
    const home = scoredPlace('home', 'Vilnius', 41);
    const { container } = render(<HomeAnchor home={home} best={null} />);

    expect(container.querySelector('.home-anchor-title')?.textContent).toBe('Vilnius');
    expect(container.querySelector('.home-anchor-icon')).not.toBeNull();
  });

  it('says this is the sunniest spot around when there is no better place', () => {
    const home = scoredPlace('home', 'Vilnius', 41);
    render(<HomeAnchor home={home} best={null} />);

    expect(screen.getByText('This is the sunniest spot around.')).toBeTruthy();
  });

  it('says the same thing when the best result IS home itself', () => {
    const home = scoredPlace('home', 'Vilnius', 41);
    render(<HomeAnchor home={home} best={home} />);

    expect(screen.getByText('This is the sunniest spot around.')).toBeTruthy();
  });

  it('reads as gorgeous-at-home when home already scores high and nowhere meaningfully beats it', () => {
    const home = scoredPlace('home', 'Vilnius', 85);
    const best = scoredPlace('c1', 'Trakai', 90);
    render(<HomeAnchor home={home} best={best} />);

    expect(screen.getByText('Gorgeous right here - no need to go anywhere.')).toBeTruthy();
  });

  it('names the better place and the delta once it clears the worth-the-trip margin', () => {
    const home = scoredPlace('home', 'Vilnius', 40);
    const best = scoredPlace('c1', 'Trakai', 60);
    render(<HomeAnchor home={home} best={best} />);

    expect(screen.getByText('Trakai beats staying put by +20. Worth the trip.')).toBeTruthy();
  });
});

describe('HomeAnchor - CompareBarRow (the app\'s "spine")', () => {
  it('plots Home against the best place when a genuine second point exists', () => {
    const home = scoredPlace('home', 'Vilnius', 40);
    const best = scoredPlace('c1', 'Trakai', 60);
    const { container } = render(<HomeAnchor home={home} best={best} />);

    expect(container.querySelector('.home-anchor-compare')).not.toBeNull();
    expect(screen.getByRole('img', { name: 'Home, 40' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Trakai, 60' })).toBeTruthy();
  });

  it('drops the comparison when there is no best place to plot', () => {
    const home = scoredPlace('home', 'Vilnius', 40);
    const { container } = render(<HomeAnchor home={home} best={null} />);

    expect(container.querySelector('.home-anchor-compare')).toBeNull();
  });

  it('drops the comparison when the best place IS home - a chart against itself says nothing new', () => {
    const home = scoredPlace('home', 'Vilnius', 40);
    const { container } = render(<HomeAnchor home={home} best={home} />);

    expect(container.querySelector('.home-anchor-compare')).toBeNull();
  });
});
