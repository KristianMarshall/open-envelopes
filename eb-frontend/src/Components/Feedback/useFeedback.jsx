// Send feedback (docs/code/feedback.md), for whatever opens it: the sidebar,
// the error page and the assistant's Report this answer. Asks the server first whether this install sends
// comments to the team, then shows the form, or the way to GitHub.
import { use, useState } from "react";
import { StateContext } from "../../Context";
import { fetchWrapper } from "../../utils/api";
import FeedbackDialog from "./FeedbackDialog";
import PublicFeedbackDialog from "./PublicFeedbackDialog";

/**
 * @param {string} [error] - The message of the error the person is looking at, sent along
 * @returns {{ openFeedback: (answer?: string) => Promise<void>, feedbackDialog: React.ReactNode }}
 *   `answer`: the assistant's answer to report
 */
export default function useFeedback(error) {
  const { setSnackbar } = use(StateContext);
  // GET /api/feedback's answer while the dialog is open
  const [sender, setSender] = useState(null);
  const [answer, setAnswer] = useState(null);
  const close = () => setSender(null);

  const openFeedback = async (reported = null) => {
    setAnswer(reported);
    try {
      setSender(await fetchWrapper({ url: "feedback" }));
    } catch (fetchError) {
      setSnackbar({ severity: "error", children: fetchError.message });
    }
  };

  let feedbackDialog = null;
  if (sender?.enabled) feedbackDialog = <FeedbackDialog sender={sender} error={error} answer={answer} onClose={close} />;
  else if (sender) feedbackDialog = <PublicFeedbackDialog onClose={close} />;
  return { openFeedback, feedbackDialog };
}
