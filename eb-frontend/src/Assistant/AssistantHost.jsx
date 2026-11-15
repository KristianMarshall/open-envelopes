// Mounts the assistant panel in MainLayout. The panel (MUI X Chat and the AI
// SDK client, a large chunk) loads the first time the assistant is opened and
// then stays mounted, so the conversation survives closing the panel and
// navigating between pages.
import { lazy, Suspense, use, useState } from "react";
import { StateContext } from "../Context";

const AssistantPanel = lazy(() => import("./AssistantPanel"));

export default function AssistantHost() {
  const { assistantOpen, setAssistantOpen } = use(StateContext);
  const [wasOpened, setWasOpened] = useState(false);
  if (assistantOpen && !wasOpened) setWasOpened(true);

  if (!wasOpened) return null;
  return (
    <Suspense fallback={null}>
      <AssistantPanel
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
      />
    </Suspense>
  );
}
