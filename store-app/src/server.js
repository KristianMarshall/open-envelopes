// Asks a budget's server whether it is there, before adding it and while it
// can't be reached.

import { DEMO_ADDRESS } from "./address";

const TIMEOUT_MS = 10_000;

async function ask(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Whether the budget's server and its database answer; the demo has neither, only its page */
export async function serverAnswers(address) {
  try {
    if (address === DEMO_ADDRESS) return (await ask(address)).ok;
    return (await (await ask(`${address}/api/health`)).json()).ok === true;
  } catch {
    return false;
  }
}

/**
 * What is at an address: "ok", "none" (no budget answers) or "old" (a budget
 * from before the app's sign-in, version 2.40.4). The sign-in refuses an
 * empty request with 400, or 429 after too many; an old server doesn't know it.
 */
export async function budgetAt(address) {
  if (!(await serverAnswers(address))) return "none";
  try {
    const { status } = await ask(`${address}/api/app-sign-in/session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    return status === 400 || status === 429 ? "ok" : "old";
  } catch {
    return "none";
  }
}
