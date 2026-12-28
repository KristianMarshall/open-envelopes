// The assistant's side of its getting-started tour (Components/GettingStarted/
// tours.js `assistant`): when the panel opens during it, a new chat starts with
// a request made from the user's own envelopes typed in the composer, for the
// user to send. Closing the panel ends the tour, since the rest of it is in the
// chat.
import { useEffect, useEffectEvent, useState } from "react";
import { endTour, useTour } from "../Components/GettingStarted/tour";
import { fetchWrapper } from "../utils/api";
import { firstRequest } from "./firstRequest";

/**
 * @param {object} options
 * @param {boolean} options.open - the panel is open
 * @param {() => void} options.onStart - starts a new chat
 * @returns {{ touring: boolean, typed: string|null }} whether the tour is on
 *   (paused or not), and the request to type in the composer
 */
export default function useAssistantTour({ open, onStart }) {
  const tour = useTour();
  const touring = tour?.id === "assistant";
  const inChat = touring && open;
  const pastTheButton = touring && tour.index > 0;
  const [typed, setTyped] = useState(null);

  const start = useEffectEvent(onStart);
  useEffect(() => {
    if (!inChat) return;
    let ignore = false;
    start();
    fetchWrapper({ url: "category/balance", searchParams: { filterHidden: true } })
      .catch(() => []) // the request then names no envelope
      .then((envelopes) => {
        if (!ignore) setTyped(firstRequest(envelopes));
      });
    return () => {
      ignore = true;
      setTyped(null);
    };
  }, [inChat]);

  useEffect(() => {
    if (pastTheButton && !open) endTour();
  }, [pastTheButton, open]);

  return { touring, typed };
}
