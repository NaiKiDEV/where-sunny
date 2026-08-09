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
