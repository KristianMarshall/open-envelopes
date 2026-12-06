// The getting-started checklist's per-user flags (opened by itself once,
// hidden, welcomed), faked for one page: the read-only projects share one test
// user, so a test that hid the checklist for real would hide it in the tests
// running beside it. The user is welcomed unless a test says otherwise, so the
// welcome doesn't greet the page. GET /api/user answers the real row with the
// flags from `state.flags` (a test may add more columns, such as a colour),
// and PATCH /api/user/getting-started changes them there and records the body
// in `state.patches`.
async function fakeGettingStartedUser(page, flags = {}) {
  const state = {
    flags: {
      userGettingStartedOpened: false,
      userGettingStartedHidden: false,
      userWelcomed: true,
      ...flags,
    },
    patches: [],
  };
  await page.route("**/api/user", async (route) => {
    const response = await route.fetch();
    const [row] = await response.json();
    return route.fulfill({ response, json: [{ ...row, ...state.flags }] });
  });
  await page.route("**/api/user/getting-started", (route) => {
    const body = route.request().postDataJSON();
    state.patches.push(body);
    state.flags = { ...state.flags, ...body };
    return route.fulfill({ json: state.flags });
  });
  return state;
}

module.exports = { fakeGettingStartedUser };
