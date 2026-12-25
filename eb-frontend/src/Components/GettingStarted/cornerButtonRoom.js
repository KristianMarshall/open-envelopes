// Room at the end of a docked panel in the corner that the getting-started
// and tour buttons share (GettingStartedFab.jsx, TourPanel.jsx), so its last
// lines scroll clear of them. The buttons set it while they show, by rendering
// `<GlobalStyles styles={cornerButtonShown} />`; a panel's bottom padding is
// `CORNER_BUTTON_ROOM`.
const ROOM = "--corner-button-room";

export const CORNER_BUTTON_ROOM = `var(${ROOM}, 16px)`;

// The button (48px), its distance to the corner (24px) and a gap
export const cornerButtonShown = { ":root": { [ROOM]: "88px" } };
