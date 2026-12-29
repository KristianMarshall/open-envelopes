// Usage analytics (docs/code/usage.md): tells the server which page is opened,
// by its name only. Only the hosted households count them; the first answer
// from any other install says so, and nothing more is sent. The sample budget
// sends nothing.
import { useEffect } from "react";
import { DateTime } from "luxon";
import { useLocation } from "react-router";
import { visitedPage } from "../utils/visitedPage";
import { fetchWrapper } from "../utils/api";
import { isSampleBudget } from "../SampleBudget/sampleMode";

// An installed app stays open for days: coming back to it after this long (ms)
// is a visit too
const AWAY = 30 * 60 * 1000;

let enabled = !isSampleBudget;

async function record(page) {
  if (!enabled) return;
  try {
    const answer = await fetchWrapper({
      method: "POST",
      url: "usage",
      body: { page, today: DateTime.local().toISODate() },
    });
    enabled = answer.enabled;
  } catch {
    // A visit that isn't counted is nothing to bother anyone with
  }
}

export default function usePageVisits(signedIn) {
  const page = visitedPage(useLocation().pathname);
  useEffect(() => {
    if (!signedIn || !page) return;
    record(page);
    let hiddenAt = null;
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt !== null && Date.now() - hiddenAt >= AWAY) record(page);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [signedIn, page]);
}
