export function makeUserMarkerElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'user-marker';
  el.innerHTML = '<div class="user-marker-pulse"></div><div class="user-marker-dot"></div>';
  return el;
}

export function makeNavPuckElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'nav-puck';
  el.innerHTML =
    '<svg viewBox="0 0 24 24" class="nav-puck-arrow" aria-hidden="true">' +
    '<path d="M12 2 L19 20 L12 16 L5 20 Z"/>' +
    '</svg>';
  return el;
}

export function makeOpenPlaceMarkerElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'open-place-marker';
  el.innerHTML =
    '<svg viewBox="0 0 24 24" class="open-place-marker-pin" aria-hidden="true">' +
    '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/>' +
    '<circle cx="12" cy="10" r="3" class="open-place-marker-eye"/>' +
    '</svg>';
  return el;
}
