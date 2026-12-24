// What Send feedback sends along with a comment (docs/code/feedback.md): the
// page's name and the app's version and device. The dialog shows exactly this.
import { deviceLabel } from "../../Backups/deviceCopiesRules";
import { sidebarRoutes } from "../../Routes/routes";

export const REPOSITORY = "https://github.com/KristianMarshall/open-envelopes";

/** The page's name in the menu ("Transactions"), else its path ("/settings/users") */
export function pageName(pathname) {
  const page = sidebarRoutes.find(({ path }) => path.replace(/^\/?/, "/") === pathname);
  return page?.name ?? pathname;
}

/** "v2.53.0, Chrome on Android, 480 × 1120" */
export const appText = (version, { navigator, innerWidth, innerHeight }) =>
  `v${version}, ${deviceLabel(navigator.userAgent)}, ${innerWidth} × ${innerHeight}`;

/** A new public issue with only the app's version filled in, for an install that sends nothing itself */
export const publicIssueUrl = (version) =>
  `${REPOSITORY}/issues/new?body=${encodeURIComponent(`\n\nOpen Envelopes v${version}`)}`;
