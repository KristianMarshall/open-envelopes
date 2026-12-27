// The icons in public/ (android-chrome, maskable, favicons, apple-touch-icon, mstile)
// are made from src/Assets/logoNight.png (the night logo); regenerate them from it.
// public/logo-day-192x192.png, the top bar's logo on the light scheme, is made from
// src/Assets/logoDay.png. Both come from the website repository's
// design/logo-colours.py, which recolours the original moneyEnvelope.png.
// The icons with a background (maskable, apple-touch-icon, and the store app's) have
// a light slate one, #A9B8C9: the envelope's dark flap disappeared into a near-black one.
// When a maskable icon's picture changes, change its file name too: Chrome doesn't
// download an installed app's icons again while this list stays the same.
// safari-pinned-tab.svg is not listed: it is black and white, for Safari's pinned
// tabs (index.html), and Android used it as the installed app's icon.
export const manifestConfig = {
  name: "Open Envelopes",
  short_name: "Open Envelopes",
  icons: [
    {
      src: "/android-chrome-192x192.png",
      sizes: "192x192",
      type: "image/png",
    },
    {
      src: "/android-chrome-512x512.png",
      sizes: "512x512",
      type: "image/png",
    },
    {
      src: "/apple-touch-icon.png",
      sizes: "180x180",
      type: "image/png",
      purpose: "apple touch icon",
    },
    // {
    //   src: "/maskable-slate-192x192.png",
    //   sizes: "192x192",
    //   type: "image/png",
    //   purpose: "maskable",
    // },
    {
      src: "/maskable-slate-512x512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
    {
      src: "/maskable-slate-4096x4096.png",
      sizes: "4096x4096",
      type: "image/png",
      purpose: "maskable",
    },
  ],
  theme_color: "#272727",
  background_color: "#2E2E2E",
  display: "standalone",
};
