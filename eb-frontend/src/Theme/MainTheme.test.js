import { expect, test } from "vitest";
import { getContrastRatio } from "@mui/material/styles";
import appTheme, { ACCENTS, makeAppTheme } from "./MainTheme";

const schemes = (theme) => theme.colorSchemes;

test("the default theme is Material UI's green 800 with our panel and top bar colours", () => {
  const { light, dark } = schemes(appTheme);
  expect(light.palette.primary).toMatchObject({ main: "#2e7d32", light: "#66bb6a", dark: "#1b5e20" });
  expect(dark.palette.primary).toMatchObject({ main: "#a5d6a7", light: "#e8f5e9", dark: "#66bb6a" });
  expect(light.palette.background).toMatchObject({ sidebar: "#f5f6f8", default: "#fff" });
  expect(dark.palette.background).toMatchObject({ sidebar: "#1e1e1e", default: "#121212" });
  expect(light.palette.topBar).toEqual({ main: "#2e7d32", contrastText: "#fff" });
  expect(dark.palette.topBar).toEqual({ main: "#212121", contrastText: "#fff" });
});

test("every accent reads as text on white and on the dark page", () => {
  for (const { name } of ACCENTS) {
    const { light, dark } = schemes(makeAppTheme({ accent: name }));
    expect(getContrastRatio(light.palette.primary.main, "#fff"), name).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(dark.palette.primary.main, "#121212"), name).toBeGreaterThanOrEqual(4.5);
  }
});

test("an accent colours primary and the light top bar", () => {
  const { light, dark } = schemes(makeAppTheme({ accent: "teal" }));
  expect(light.palette.primary.main).toBe("#00796b");
  expect(dark.palette.primary.main).toBe("#80cbc4");
  expect(light.palette.topBar.main).toBe("#00796b");
  expect(dark.palette.topBar.main).toBe("#212121");
});

test("the logo takes the accent, and the app icon's green for the default", () => {
  for (const { name } of ACCENTS) {
    const { light, dark } = schemes(makeAppTheme({ accent: name }));
    expect(dark.palette.logo, name).toEqual(light.palette.logo);
    const { envelope, dark: background } = light.palette.logo;
    expect(getContrastRatio(envelope, background), name).toBeGreaterThanOrEqual(7);
    if (name === "green") expect(background).toBe("#2A5240");
    else expect(background, name).not.toBe("#2A5240");
  }
});

test("tinted panels and the accent top bar in the dark scheme", () => {
  const { light, dark } = schemes(
    makeAppTheme({ accent: "teal", panels: "tinted", darkTopBar: "accent" }),
  );
  expect(light.palette.background.sidebar).toBe("rgb(239, 246, 246)");
  expect(dark.palette.background.sidebar).toBe("rgb(23, 36, 35)");
  expect(dark.palette.topBar).toEqual({ main: "#00796b", contrastText: "#fff" });
});

test("a custom accent is used on white and lightened for the dark page", () => {
  const { light, dark } = schemes(makeAppTheme({ accent: "#8e24aa" }));
  expect(light.palette.primary.main).toBe("#8e24aa");
  expect(dark.palette.primary.main).toBe("rgb(198, 145, 212)");
});

test("a custom accent too light for white text is darkened, not refused", () => {
  const { light } = schemes(makeAppTheme({ accent: "#ffeb3b" }));
  expect(getContrastRatio(light.palette.primary.main, "#fff")).toBeGreaterThanOrEqual(4.5);
  expect(light.palette.topBar.contrastText).toBe("#fff");
});

test("any custom accent reads on white and, lightened, on the dark page", () => {
  const colours = ["#000000", "#ffffff", "#808080", "#ffeb3b", "#00ff00", "#0000ff", "#ff0000", "#123456", "#fefefe", "#010101"];
  for (const accent of colours) {
    const { light, dark } = schemes(makeAppTheme({ accent }));
    expect(getContrastRatio(light.palette.primary.main, "#fff"), accent).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(dark.palette.primary.main, "#121212"), accent).toBeGreaterThanOrEqual(4.5);
  }
});

test("choices that aren't valid fall back to the default", () => {
  const theme = makeAppTheme({ accent: "#ffeb3b99", panels: "loud", darkTopBar: null });
  expect(schemes(theme).light.palette.primary.main).toBe("#2e7d32");
  expect(schemes(theme).light.palette.background.sidebar).toBe("#f5f6f8");
  expect(schemes(makeAppTheme({ accent: "magenta" })).light.palette.primary.main).toBe("#2e7d32");
});
