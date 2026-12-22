import { useEffect, useRef } from 'react';

const IDLE_MS = 900;
const MIN_THUMB_PX = 32;

interface ScrollbarProps {
  axis?: 'x' | 'y';
}

export function Scrollbar({ axis = 'y' }: ScrollbarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    const area = track?.previousElementSibling;
    if (!track || !thumb || !(area instanceof HTMLElement)) return;
    if (typeof ResizeObserver === 'undefined') return;

    const isY = axis === 'y';
    let idleTimer: number | undefined;

    const measure = () => {
      const visible = isY ? area.clientHeight : area.clientWidth;
      const total = isY ? area.scrollHeight : area.scrollWidth;
      return { visible, overflow: total - visible, total };
    };

    const travel = () =>
      isY ? track.clientHeight - thumb.offsetHeight : track.clientWidth - thumb.offsetWidth;

    const moveThumb = () => {
      const { overflow } = measure();
      if (overflow <= 1) return;
      const progress = (isY ? area.scrollTop : area.scrollLeft) / overflow;
      const offset = Math.min(1, Math.max(0, progress)) * travel();
      thumb.style.transform = isY ? `translateY(${offset}px)` : `translateX(${offset}px)`;
    };

    const layout = () => {
      const { visible, overflow, total } = measure();
      track.hidden = overflow <= 1;
      if (track.hidden) return;
      track.style.setProperty('--area-top', `${area.offsetTop}px`);
      track.style.setProperty('--area-left', `${area.offsetLeft}px`);
      track.style.setProperty('--area-width', `${area.offsetWidth}px`);
      track.style.setProperty('--area-height', `${area.offsetHeight}px`);
      const trackLength = isY ? track.clientHeight : track.clientWidth;
      const length = `${Math.max(MIN_THUMB_PX, (visible / total) * trackLength)}px`;
      if (isY) thumb.style.height = length;
      else thumb.style.width = length;
      moveThumb();
    };

    const onScroll = () => {
      moveThumb();
      track.classList.add('is-scrolling');
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => track.classList.remove('is-scrolling'), IDLE_MS);
    };

    const onPointerDown = (down: PointerEvent) => {
      if (down.button !== 0) return;
      down.preventDefault();
      thumb.setPointerCapture(down.pointerId);
      track.classList.add('is-dragging');
      const startPointer = isY ? down.clientY : down.clientX;
      const startScroll = isY ? area.scrollTop : area.scrollLeft;

      const onMove = (move: PointerEvent) => {
        const moved = (isY ? move.clientY : move.clientX) - startPointer;
        const next = startScroll + (moved * measure().overflow) / Math.max(1, travel());
        if (isY) area.scrollTop = next;
        else area.scrollLeft = next;
      };
      const onEnd = () => {
        track.classList.remove('is-dragging');
        thumb.removeEventListener('pointermove', onMove);
        thumb.removeEventListener('lostpointercapture', onEnd);
      };
      thumb.addEventListener('pointermove', onMove);
      thumb.addEventListener('lostpointercapture', onEnd);
    };

    const sizes = new ResizeObserver(layout);
    const observeContent = () => {
      sizes.disconnect();
      sizes.observe(area);
      for (const child of area.children) sizes.observe(child);
    };
    const content = new MutationObserver(observeContent);

    observeContent();
    content.observe(area, { childList: true });
    area.addEventListener('scroll', onScroll, { passive: true });
    thumb.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.clearTimeout(idleTimer);
      sizes.disconnect();
      content.disconnect();
      area.removeEventListener('scroll', onScroll);
      thumb.removeEventListener('pointerdown', onPointerDown);
    };
  }, [axis]);

  return (
    <div
      ref={trackRef}
      className={`scrollbar scrollbar--${axis}`}
      aria-hidden
      hidden
      onClick={(e) => e.stopPropagation()}
    >
      <div ref={thumbRef} className="scrollbar-thumb" />
    </div>
  );
}
