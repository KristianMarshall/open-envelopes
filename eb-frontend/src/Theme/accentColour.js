// Colour maths for a user's own accent (Settings > Display and updates, the
// picker in Pages/Settings/ColoursSection.jsx): hue and depth sliders to a hex
// colour and back, and the adjustment that keeps any colour readable. No colour
// is ever refused; one too light for white text is darkened, keeping its hue.
import { getContrastRatio } from "@mui/material/styles";

const MIN_CONTRAST = 4.5;
const SATURATION = 70; // the sliders pick hue and depth; the colour is this saturated

export const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

const toHex = (channels) =>
  `#${channels.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

/** `#rrggbb` for a hue (0-360), saturation and lightness (both 0-100) */
export function hslToHex(hue, saturation, lightness) {
  const s = saturation / 100;
  const l = lightness / 100;
  const a = s * Math.min(l, 1 - l);
  const channel = (n) => {
    const k = (n + hue / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return toHex([channel(0), channel(8), channel(4)]);
}

/** `{ hue, saturation, lightness }` of a `#rrggbb` colour */
export function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { hue: 0, saturation: 0, lightness: lightness * 100 };
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  let hue;
  if (max === r) hue = ((g - b) / delta + 6) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  return { hue: hue * 60, saturation: saturation * 100, lightness: lightness * 100 };
}

/** The colour the two sliders mean: a hue and a depth (0 light to 100 dark) */
export const colourFromSliders = (hue, depth) => hslToHex(hue, SATURATION, 90 - depth * 0.7);

/** The sliders' positions for a colour (the nearest depth if it is off their scale) */
export function slidersFromColour(hex) {
  const { hue, lightness } = hexToHsl(hex);
  return { hue: Math.round(hue), depth: Math.min(100, Math.max(0, Math.round((90 - lightness) / 0.7))) };
}

/**
 * The colour the app uses for a chosen `#rrggbb`: itself when text on it reads
 * on white (4.5:1), otherwise the same hue darkened just enough to. Scaling the
 * channels keeps the hue; a colour already dark enough comes back unchanged.
 */
export function readableAccent(colour) {
  if (getContrastRatio(colour, "#fff") >= MIN_CONTRAST) return colour.toLowerCase();
  const channels = [1, 3, 5].map((start) => parseInt(colour.slice(start, start + 2), 16));
  const scaled = (factor) => toHex(channels.map((value) => value * factor));
  // Factor 0 is black, which always passes; 1 is the colour, which doesn't
  let pass = 0;
  let fail = 1;
  for (let step = 0; step < 12; step++) {
    const middle = (pass + fail) / 2;
    if (getContrastRatio(scaled(middle), "#fff") >= MIN_CONTRAST) pass = middle;
    else fail = middle;
  }
  return scaled(pass);
}
