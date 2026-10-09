# Where Sunny? ☀️

Find where the sun is actually shining — nearby, a day trip, or a flight away.

A backend-less PWA: a fullscreen map that scores every reachable place by a
**sun score** (sunshine hours, cloud cover, rain probability, temperature
comfort) computed from live [Open-Meteo](https://open-meteo.com) forecasts,
and tells you whether the trip beats staying home.

## Stack

- **Vite + React 19 + TypeScript**, installable PWA (`vite-plugin-pwa`)
- **MapLibre GL** with free no-key vector tiles (OpenFreeMap)
- **TanStack Query** (+ IndexedDB persistence) for forecast caching, **Zustand** for app state
- **Open-Meteo** forecast + geocoding APIs — free, no key, CORS-enabled
- Bundled **GeoNames** city dataset (~69k places), **OurAirports** airport
  dataset (~4.1k), and a **passport-index** visa-requirement matrix as static
  travel data — no backend, no API keys
- **Vitest** for the pure-TS core domain

## Development

```bash
pnpm install
pnpm setup:data   # builds public/data/*.json (cities, airports, countries, icons, visa matrix) + PWA icons
pnpm dev
```

`pnpm test` runs the core-domain test suite; `pnpm build` type-checks and
produces the production bundle in `dist/`. Individual datasets can be
rebuilt on their own via `pnpm setup:countries` / `pnpm setup:airports`, or
by running the relevant `scripts/build-*.mjs` file directly.

## How it works

1. Pick an origin (geolocation or search) and a travel tier
   (Nearby 50 km · Day trip 300 km · Getaway 1000 km · Flight 3000 km).
2. The bundled city list is filtered to ≤300 candidates within range.
3. One batched Open-Meteo request per ~100 candidates fetches daily
   forecasts (a handful of HTTP calls total, cached client-side).
4. Every place gets a 0–100 sun score per day; the best day within your time
   window (today / tomorrow / weekend / 7 days / 16-day outlook) ranks the
   list and colors the map. A comfort preset (cool / mild / hot / any) tunes
   what "good" means.
5. Any place can be **watched** regardless of range or size — search it, star
   it, and it always shows its forecast, marker, and details. Airports are
   searchable and browsable the same way, as a distinct map layer.
6. Detail views cross-check the score against three independent weather
   models (ECMWF, GFS, ICON) and show an hourly sun timeline, air quality,
   sea/marine conditions, snow, night-sky/light-pollution info, wind
   movement, and rain radar — so you can see both how confident the forecast
   is and _when_ the sun actually appears.
7. Practical trip info lives alongside the forecast: nearby attractions and
   public holidays, a destination guide, local time and currency, visa
   requirements for your passport, and deep-links to accommodation and live
   flight prices (Google Flights, Skyscanner, Kayak).
8. **Trips** let you chain places into a route, share it, and get live
   in-trip progress (next stop, distance remaining, off-route detection)
   while the trip is underway. A **Suggestions** view recommends places to
   visit based on their sun score.

## Data & attribution

- Weather: [Open-Meteo](https://open-meteo.com) (CC-BY 4.0, non-commercial free tier)
- Places: [GeoNames](https://www.geonames.org) (CC-BY 4.0)
- Airports: [OurAirports](https://ourairports.com/data/) (Public Domain)
- Visa requirements: [passport-index-dataset](https://github.com/ilyankou/passport-index-dataset) (MIT)
- Map tiles: [OpenFreeMap](https://openfreemap.org) © OpenStreetMap contributors
