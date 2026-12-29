// The logo inside the app: the app icon's money envelope, drawn here so it can
// take the user's accent. Its colours are the palette's `logo`
// (Theme/logoColours.js). The icons in public/ are pictures and stay green:
// an installed app can't change its icon with a setting.
import { useTheme } from "@mui/material/styles";

/**
 * @param {object} props
 * @param {number} props.size - width and height, in pixels
 * @param {boolean} [props.background] - on its dark rounded square, as the app
 *   icon is, for where the pale envelope alone would be too faint
 * @param {string} [props.label] - its accessible name; decorative without one
 * @param {object} [props.style]
 */
export default function AppLogo({ size, background = false, label, style }) {
  const colours = useTheme().palette.logo;
  return (
    <svg
      width={size}
      height={size}
      // The envelope is 200 wide. The background leaves room around it and has
      // it a little above the middle: its pointed flap makes it look low there
      viewBox={background ? "-36 -30 272 272" : "-8 -14 216 216"}
      // A flex row that is full (the top bar on a phone) would shrink it
      style={{ flexShrink: 0, ...style }}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {background && <rect x="-36" y="-30" width="272" height="272" rx="55" fill={colours.dark} />}
      <path fill={colours.flap} d="M1 75 100 1l99 74v60H1z" />
      {/* The bill: its print, the paper, then the print on the paper */}
      <path fill={colours.dark} d="M29 68h142v50H29z" />
      <path
        fill={colours.bill}
        d="M54.5 74.3h91l4.7 3.9c0 6 4 9 10.3 8.6l4.7 4V130H34.8V90.8l4.7-4c6.3.4 10.3-2.6 10.3-8.6z"
      />
      <g fill={colours.dark}>
        <ellipse cx="59.3" cy="103.5" rx="8.7" ry="8.8" />
        <ellipse cx="142.5" cy="103.5" rx="8.7" ry="8.8" />
        <ellipse cx="100" cy="102.7" rx="17.7" ry="23" />
      </g>
      <g fill="none" stroke={colours.bill} strokeLinecap="round">
        <path
          strokeWidth="5"
          d="M106 93.3c-2.3-1.1-4.6-1.7-6.7-1.7-3.3 0-5.2 2.2-5.2 5.4 0 7.2 11.2 5 11.2 11.5 0 3.4-2.5 5.4-6.2 5.4-1.9 0-3.2-.4-4.6-1.1"
        />
        <path strokeWidth="3.6" d="m102.2 86.2-.4 4.5M99.2 114.5l-.4 4.5" />
      </g>
      <path fill={colours.envelope} d="M1 76.5l99 54 99-54v111H1z" />
      <path fill={colours.fold} d="M1 184.6 95.4 128l4.6 2.5 4.6-2.5L199 184.6v3.1l-99-53.4L1 187.7z" />
    </svg>
  );
}
