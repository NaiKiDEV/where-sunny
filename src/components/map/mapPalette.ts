import type { Theme } from '../../lib/appearance';

interface MapPalette {
  placeStroke: string;
  pinStroke: string;
  radius: string;
  routeCasing: string;
  airport: string;
  airportOutline: string;
  airportLabel: string;
  airportHalo: string;
  arrow: string;
  arrowOutline: string;
  stopStroke: string;
  stopName: string;
  stopNameHalo: string;
  unscored: string;
  unscoredText: string;
}

export const MAP_PALETTE: Record<Theme, MapPalette> = {
  light: {
    placeStroke: '#fffdf7',
    pinStroke: '#2b2115',
    radius: '#c97a06',
    routeCasing: '#fffdf7',
    airport: '#2f6ea6',
    airportOutline: 'rgba(255, 255, 255, 0.95)',
    airportLabel: '#1c3d5a',
    airportHalo: '#ffffff',
    arrow: '#2b2115',
    arrowOutline: 'rgba(255, 255, 255, 0.95)',
    stopStroke: '#fffdf7',
    stopName: '#231b10',
    stopNameHalo: '#fffdf7',
    unscored: '#cfc0a2',
    unscoredText: '#231b10',
  },
  dark: {
    placeStroke: '#10141a',
    pinStroke: '#f4efe5',
    radius: '#ffb53d',
    routeCasing: '#10141a',
    airport: '#92bee9',
    airportOutline: 'rgba(16, 20, 26, 0.95)',
    airportLabel: '#b9d4ee',
    airportHalo: '#10141a',
    arrow: '#f4efe5',
    arrowOutline: 'rgba(16, 20, 26, 0.95)',
    stopStroke: '#10141a',
    stopName: '#f4efe5',
    stopNameHalo: '#10141a',
    unscored: '#414a57',
    unscoredText: '#f4efe5',
  },
};
