import { useState } from 'react';
import { CloudRain, EyeOff, Layers, Radar, Sun } from 'lucide-react';
import { OverlayPopover, type OverlayOption, type SegmentedOption } from '../ui/OverlayPopover';
import { type OverlayMode, type OverlayStyle, useAppStore } from '../../state/store';
import { useEscapeKey } from './overlayHooks';

const OVERLAY_OPTIONS: OverlayOption<OverlayMode>[] = [
  { id: 'off', label: 'No overlay', hint: 'Just the map', icon: EyeOff },
  { id: 'sun', label: 'Sunshine', hint: 'Where the sun wins', icon: Sun },
  { id: 'rain', label: 'Cloud & rain', hint: 'Where it turns wet', icon: CloudRain },
  { id: 'radar', label: 'Live radar', hint: 'Rain falling right now', icon: Radar },
];

const STYLE_OPTIONS: SegmentedOption<OverlayStyle>[] = [
  { id: 'field', label: 'Filled field' },
  { id: 'glow', label: 'Soft glow' },
];

/** Floating map control that toggles the weather wash and picks sun vs cloud+rain. */
export function WeatherLayerControl() {
  const overlay = useAppStore((s) => s.overlay);
  const setOverlay = useAppStore((s) => s.setOverlay);
  const overlayStyle = useAppStore((s) => s.overlayStyle);
  const setOverlayStyle = useAppStore((s) => s.setOverlayStyle);
  const windArrows = useAppStore((s) => s.windArrows);
  const setWindArrows = useAppStore((s) => s.setWindArrows);
  const [isOpen, setOpen] = useState(false);

  // The backdrop only covers pointer dismissal - Escape is the keyboard exit.
  useEscapeKey(isOpen, () => setOpen(false));

  const isActive = overlay !== 'off' || windArrows;
  // The glow/field style picker only applies to the forecast washes; live
  // radar renders provider tiles and has no style of its own.
  const hasStylePicker = overlay === 'sun' || overlay === 'rain';

  return (
    <div className="layer-control">
      {/* haspopup is "dialog", not "menu": the panel is a radiogroup plus a
          switch, so "menu" would promise arrow-key menu semantics we do not have. */}
      <button
        type="button"
        className={`icon-chip layer-control-trigger${isActive ? ' is-active' : ''}`}
        aria-label="Weather overlay"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setOpen((v) => !v)}
      >
        <Layers size={18} strokeWidth={2} aria-hidden />
      </button>
      {isOpen && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          {/* Selecting an overlay mode dismisses the popover (a menu-item
              activation); toggling wind arrows does not, so the effect on the
              map behind it can be judged and undone without reopening. */}
          <OverlayPopover
            options={OVERLAY_OPTIONS}
            value={overlay}
            onChange={(id) => {
              setOverlay(id);
              setOpen(false);
            }}
            styleOptions={hasStylePicker ? STYLE_OPTIONS : undefined}
            styleValue={hasStylePicker ? overlayStyle : undefined}
            onStyleChange={hasStylePicker ? setOverlayStyle : undefined}
            windOn={windArrows}
            onWindChange={setWindArrows}
            ariaLabel="Weather overlay"
          />
        </>
      )}
    </div>
  );
}
