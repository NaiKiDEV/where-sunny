import { useState, type PointerEvent } from 'react';

type Pull = 'left' | 'right';

export function usePull(activeIndex: number) {
  const [pull, setPull] = useState<Pull | undefined>(undefined);
  const release = () => setPull(undefined);

  const press = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || activeIndex < 0) return;
    const target = event.target as Node;
    const pressed = [...event.currentTarget.querySelectorAll('button')].findIndex((button) =>
      button.contains(target),
    );
    if (pressed < 0 || pressed === activeIndex) return;
    setPull(pressed > activeIndex ? 'right' : 'left');
  };

  return {
    'data-pull': pull,
    onPointerDown: press,
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
  };
}
