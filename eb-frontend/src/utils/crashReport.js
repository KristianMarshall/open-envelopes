import packageInfo from "../../package.json";
import { visitedPage } from "./visitedPage";

// Our own files in a stack: the build's (/assets/Dashboard-B1x.js:2:310), or
// the dev server's (/src/Pages/...)
const FRAME = /\/(?:assets|src)\/([\w./-]+)(?:\?[^:\s)]*)?(:\d+:\d+)/g;

/**
 * What the usage analytics keep of a page that crashed (docs/code/usage.md,
 * "Errors"): never the error's message, which can hold what is in the budget.
 */
export function crashReport(error, pathname) {
  const stack = String(error?.stack ?? "").replace(error?.message, "");
  const places = [...stack.matchAll(FRAME)].slice(0, 3).map(([, file, position]) => file + position);
  return {
    page: visitedPage(pathname) ?? "Another page",
    type: error?.name ?? "Unknown",
    place: places.join(" < "),
    version: packageInfo.version,
  };
}
