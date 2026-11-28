import { expect, test } from "vitest";
import appTheme from "./MainTheme";

test("the palette's sidebar colour is added beside Material UI's own backgrounds", () => {
  const { light, dark } = appTheme.colorSchemes;
  expect(light.palette.background).toMatchObject({ sidebar: "#f5f6f8", default: "#fff" });
  expect(dark.palette.background).toMatchObject({ sidebar: "#1e1e1e", default: "#121212" });
});
