// Screen sizes the responsive specs run at, one Playwright project each (see
// playwright.config.js). Sizes are CSS pixels as the browser reports them.
//
// `touch` devices get `isMobile` and `hasTouch`, so `(hover: none)` and
// `(pointer: coarse)` match and MUI's touch behaviour applies, as on a phone.
// The real devices have a device pixel ratio of 1.25 to 2.25, but layout only
// depends on CSS pixels, so every project renders at a ratio of 1 to keep the
// baseline screenshots small.
//
// `baseline` devices also get screenshot baselines (responsive-screens.spec.js);
// every device gets the layout checks (responsive-layout.spec.js).
const DEVICES = [
  // The author's devices. Baselines use the installed-app (PWA) heights.
  {
    name: "cover",
    label: "Galaxy Z Fold 7 cover screen, installed app",
    width: 480,
    height: 1120,
    touch: true,
    baseline: true,
  },
  {
    name: "inner",
    label: "Galaxy Z Fold 7 inner screen, installed app",
    width: 875,
    height: 971,
    touch: true,
    baseline: true,
  },
  {
    name: "desktop",
    label: "Desktop browser",
    width: 1986,
    height: 1127,
    touch: false,
    baseline: true,
  },
  // The same devices in a browser tab, and the largest installed-app window
  { name: "cover-tab", label: "Fold 7 cover screen, browser tab", width: 480, height: 1002, touch: true },
  { name: "inner-tab", label: "Fold 7 inner screen, browser tab", width: 874, height: 777, touch: true },
  { name: "desktop-max", label: "Desktop app, full screen", width: 2560, height: 1600, touch: false },
  // The most common displays
  { name: "phone-360", label: "Small Android phone", width: 360, height: 800, touch: true },
  { name: "phone-390", label: "iPhone-sized phone", width: 390, height: 844, touch: true },
  { name: "tablet", label: "Tablet, portrait", width: 768, height: 1024, touch: true },
  { name: "laptop", label: "Laptop", width: 1366, height: 768, touch: false },
  { name: "desktop-hd", label: "Full HD desktop", width: 1920, height: 1080, touch: false },
];

module.exports = { DEVICES };
