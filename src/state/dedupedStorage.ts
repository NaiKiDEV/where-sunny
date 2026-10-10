import type { StateStorage } from 'zustand/middleware';

const rememberedMaps = new Set<Map<string, string>>();
let listeningTarget: EventTarget | null = null;

function forgetOtherTabWrites(event: StorageEvent) {
  if (event.storageArea && event.storageArea !== window.localStorage) return;
  for (const lastWritten of rememberedMaps) {
    if (event.key === null) lastWritten.clear();
    else lastWritten.delete(event.key);
  }
}

function listenForOtherTabs() {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  if (listeningTarget === window) return;
  window.addEventListener('storage', forgetOtherTabWrites);
  listeningTarget = window;
}

export function createDedupedStorage(base: StateStorage): StateStorage {
  const lastWritten = new Map<string, string>();
  rememberedMaps.add(lastWritten);
  listenForOtherTabs();

  return {
    getItem: (name) => base.getItem(name),
    setItem: (name, value) => {
      if (lastWritten.get(name) === value) return;
      const result = base.setItem(name, value);
      lastWritten.set(name, value);
      return result;
    },
    removeItem: (name) => {
      lastWritten.delete(name);
      return base.removeItem(name);
    },
  };
}
