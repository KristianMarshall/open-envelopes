import { routes, sidebarRoutes } from "../Routes/routes";
import { SETTINGS_SECTIONS } from "../Pages/Settings/sections";

/**
 * The page's name for the usage analytics (docs/code/usage.md): as in the menu
 * ("Transactions"), or "Settings > Accounts". Undefined for any other address,
 * so what someone types there is never sent, and for Settings' own list, which
 * a wide page skips.
 */
export function visitedPage(pathname) {
  const [first, second] = pathname.split("/").slice(1);
  if (first === routes.settings) {
    const section = SETTINGS_SECTIONS.find(({ path }) => path === second);
    return section && `Settings > ${section.title}`;
  }
  return sidebarRoutes.find(({ path }) => path.replace(/^\/?/, "/") === pathname)?.name;
}
