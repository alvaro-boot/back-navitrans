export function normalizeAka(display: string) {
  return display
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function parseAka(raw: unknown) {
  if (typeof raw !== 'string') return null;
  const display = raw.trim().replace(/\s+/g, ' ');
  if (display.length < 2 || display.length > 40) return null;
  if (!/^[\p{L}\p{N} .'\-_&+!]+$/u.test(display)) return null;
  if (!/[\p{L}\p{N}]/u.test(display)) return null;
  return { display, normalized: normalizeAka(display) };
}
