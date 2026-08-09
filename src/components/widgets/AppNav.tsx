import { Route, Settings, Star, Sun } from 'lucide-react';
import { TabBar, type TabBarItem } from '../ui/TabBar';
import type { AppTab } from '../../state/store';
import { useAppStore } from '../../state/store';

const TABS: TabBarItem[] = [
  { id: 'explore', label: 'Explore', icon: Sun },
  { id: 'trips', label: 'Trips', icon: Route },
  { id: 'watching', label: 'Watching', icon: Star },
  { id: 'you', label: 'You', icon: Settings },
];

/**
 * The app's bottom navigation dock.
 *
 * It hides on pushed surfaces rather than staying put, which is what the design
 * shows: a place detail and the suggestions surface are things you back out of,
 * not tabs you switch between. Leaving it up would offer a sideways move out of
 * a screen the user is meant to finish or dismiss.
 *
 * Search is the exception, and it is the design's own call: all three search
 * screens (nodes tBiTU/a7xUsh/w4cMq) are drawn with the dock on its perch and
 * Explore still lit. Searching is a thing you do *inside* Explore, so leaving is
 * a legitimate sideways move - and `searchMode` is cleared by `setTab`, so a tab
 * tap actually lands somewhere instead of reopening under the screen.
 *
 * Invariant: the dock is hidden only when a surface that can dismiss itself is
 * actually on screen. Every flag below is a name, not a rendered fact - `pushed`
 * says a surface *should* be showing, not that it is. `selectedPlaceKey` only
 * resolves to an actual detail inside ResultsPanel, against live results/pinned/
 * home data this component never sees - ResultsPanel self-heals the key the
 * moment it stops resolving (unpinned, banned, filtered by comfort, dropped by
 * a refetch), see the effect there. `itineraryOpen`/`suggestOpen`/`youDetail`
 * have no data to go stale against, so every transition that leaves their tab -
 * `setTab`, `closeTrips`, `enterTripView` - clears them outright instead. Both
 * are the same rule: a flag nothing can dismiss is a dock that never comes back
 * short of a reload.
 */
export function AppNav() {
  const tab = useAppStore((s) => s.tab);
  const setTab = useAppStore((s) => s.setTab);
  const selectedPlaceKey = useAppStore((s) => s.selectedPlaceKey);
  const previewPlace = useAppStore((s) => s.previewPlace);
  const suggestOpen = useAppStore((s) => s.suggestOpen);
  const itineraryOpen = useAppStore((s) => s.itineraryOpen);
  const bannedManagerOpen = useAppStore((s) => s.bannedManagerOpen);
  const youDetail = useAppStore((s) => s.youDetail);
  const tripCount = useAppStore((s) => s.trips.length);

  const pushed =
    previewPlace !== null ||
    selectedPlaceKey !== null ||
    suggestOpen ||
    itineraryOpen ||
    bannedManagerOpen ||
    youDetail !== null;
  if (pushed) return null;

  // The count the old floating Trips chip carried, kept so the dock does not
  // quietly lose information the app already showed.
  const items = TABS.map((item) =>
    item.id === 'trips' && tripCount > 0 ? { ...item, badge: tripCount } : item,
  );

  return (
    <div className="app-nav">
      <TabBar
        items={items}
        value={tab}
        onChange={(id) => setTab(id as AppTab)}
        ariaLabel="Main navigation"
      />
    </div>
  );
}
