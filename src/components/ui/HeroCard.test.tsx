// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HeroCard } from './HeroCard';

afterEach(cleanup);

describe('HeroCard', () => {
  it('renders both kickers and the forwarded headline content', () => {
    render(
      <HeroCard
        kickerLeft="Sunniest in range"
        kickerRight="48 min drive"
        score={92}
        name="Cadiz"
        sub="Spain"
        note="Best window this week"
      />
    );

    expect(screen.getByText('Sunniest in range')).toBeTruthy();
    expect(screen.getByText('48 min drive')).toBeTruthy();
    expect(screen.getByText('Cadiz')).toBeTruthy();
    expect(screen.getByText('Spain')).toBeTruthy();
    expect(screen.getByText('Best window this week')).toBeTruthy();
  });

  it('omits the hour strip when hours is not given', () => {
    const { container } = render(
      <HeroCard kickerLeft="Sunniest in range" kickerRight="48 min drive" score={92} name="Cadiz" sub="Spain" />
    );

    expect(container.querySelector('.sun-hour-strip')).toBeNull();
  });

  it('renders the hour strip when hours is a non-empty array', () => {
    const { container } = render(
      <HeroCard
        kickerLeft="Sunniest in range"
        kickerRight="48 min drive"
        score={92}
        name="Cadiz"
        sub="Spain"
        hours={[10, 20, 30]}
        hourStart="6a"
        hourEnd="8p"
      />
    );

    expect(container.querySelector('.sun-hour-strip')).not.toBeNull();
  });

  it('omits the hour strip when hours is an empty array', () => {
    const { container } = render(
      <HeroCard
        kickerLeft="Sunniest in range"
        kickerRight="48 min drive"
        score={92}
        name="Cadiz"
        sub="Spain"
        hours={[]}
        hourStart="6a"
        hourEnd="8p"
      />
    );

    expect(container.querySelector('.sun-hour-strip')).toBeNull();
  });
});
