// The icons in public/ and in store-app/assets/ are made from src/Assets/logoGreen.png,
// the envelope on its own. The logo inside the app is Components/AppLogo, the same
// drawing in the user's accent. The picture comes from the website repository's design/logo-colours.py, which
// recolours the original moneyEnvelope.png. An icon's background is #2A5240, the colour
// of the bill's print, and the envelope sits a little above its middle: the pointed
// flap makes it look low otherwise.
// The icons before it are kept in case they come back: src/Assets/oldIcons/ (the grey
// one, and the navy envelope on near-black), logoNight.png and logoDay.png.
// When an icon's picture changes, change its file name too (favicons and the
// apple-touch-icon in index.html as well): Chrome doesn't download an installed app's
// icons again while this list stays the same, and browsers keep a picture they have.
// safari-pinned-tab.svg is not listed: it is black and white, for Safari's pinned
// tabs (index.html), and Android used it as the installed app's icon.
export const manifestConfig = {
  name: "Open Envelopes",
  short_name: "Open Envelopes",
  icons: [
    {
      src: "/icon-green-192x192.png",
      sizes: "192x192",
      type: "image/png",
    },
    {
      src: "/icon-green-512x512.png",
      sizes: "512x512",
      type: "image/png",
    },
    {
      src: "/apple-touch-icon-green.png",
      sizes: "180x180",
      type: "image/png",
      purpose: "apple touch icon",
    },
    // {
    //   src: "/maskable-green-192x192.png",
    //   sizes: "192x192",
    //   type: "image/png",
    //   purpose: "maskable",
    // },
    {
      src: "/maskable-green-512x512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
    {
      src: "/maskable-green-4096x4096.png",
      sizes: "4096x4096",
      type: "image/png",
      purpose: "maskable",
    },
  ],
  theme_color: "#272727",
  background_color: "#2E2E2E",
  display: "standalone",
};
