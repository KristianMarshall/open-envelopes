// The pure part of Update now (InstallUpdateDialog.jsx; plan:
// docs/features/update-now-and-reload.md): whether the dialog's update is done,
// from GET /api/updates while it polls.

/**
 * The updater's result for the update requested at `since` (an ISO time from
 * POST /api/updates/install): update.json (`autoUpdate.last`) once it is
 * newer than the request, else null while it runs
 */
export function updateResult(updates, since) {
  const last = updates?.autoUpdate?.last;
  if (!last || !since) return null;
  return Date.parse(last.time) > Date.parse(since) ? last : null;
}
