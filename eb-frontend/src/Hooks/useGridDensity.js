import { useCallback, useState } from "react";

export const DENSITIES = [
  { value: "compact", label: "Compact" },
  { value: "standard", label: "Standard" },
  { value: "comfortable", label: "Comfortable" },
];

export const DEFAULT_DENSITY = "compact";
const STORAGE_KEY = "gridDensity";

const isDensity = (value) =>
  DENSITIES.some((density) => density.value === value);

function readDensity() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isDensity(stored)) return stored;
  } catch {
    // Storage can be blocked, e.g. in a private window
  }
  return DEFAULT_DENSITY;
}

/**
 * The row density of every data grid. It is kept per device in localStorage,
 * so a phone and a desktop can differ. Used once, by MainLayout, which shares
 * it through StateContext.
 */
export default function useGridDensity() {
  const [density, setDensity] = useState(readDensity);

  const chooseDensity = useCallback((newDensity) => {
    if (!isDensity(newDensity)) return;
    setDensity(newDensity);
    try {
      localStorage.setItem(STORAGE_KEY, newDensity);
    } catch {
      // Not saved, the choice still applies until the page is reloaded
    }
  }, []);

  return [density, chooseDensity];
}
