// What a browser's user agent says about a device, in words a person knows
// it by: "Chrome on Windows". Only for showing; any client can claim any of it.

// In this order: Edge, Opera and Samsung's browser also say "Chrome", and
// Chrome also says "Safari"
const BROWSERS = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/(Firefox|FxiOS)\//, "Firefox"],
  [/(Chrome|CriOS)\//, "Chrome"],
  [/Safari\//, "Safari"],
];
const SYSTEMS = [
  [/iPhone/, "iPhone", "phone"],
  [/iPad/, "iPad", "tablet"],
  [/Android.*Mobile/, "Android", "phone"],
  [/Android/, "Android", "tablet"],
  [/Windows/, "Windows", "computer"],
  [/CrOS/, "ChromeOS", "computer"],
  [/Macintosh/, "Mac", "computer"],
  [/Linux/, "Linux", "computer"],
];

/** `{ label, kind }`, where `kind` is "phone", "tablet" or "computer" */
function deviceFrom(userAgent) {
  const text = String(userAgent ?? "");
  const browser = BROWSERS.find(([pattern]) => pattern.test(text))?.[1] ?? "A browser";
  const [, system, kind] = SYSTEMS.find(([pattern]) => pattern.test(text)) ?? [];
  return { label: system ? `${browser} on ${system}` : browser, kind: kind ?? "computer" };
}

module.exports = { deviceFrom };
