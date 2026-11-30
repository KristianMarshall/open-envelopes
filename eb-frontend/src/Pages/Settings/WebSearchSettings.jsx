import { useState } from "react";
import { useRevalidator } from "react-router";
import { Alert, FormControlLabel, Stack, Switch, Typography } from "@mui/material";
import { fetchWrapper } from "../../utils/api";

// The "Web search" section of Settings > Assistant: whether the assistant may
// use its model provider's own web search, for the whole household
// (PATCH /api/assistant/web-search; `enabled` is GET /api/assistant's
// `webSearch`). See docs/features/assistant-web-search.md.
export function WebSearchSettings({ enabled }) {
  const revalidator = useRevalidator();
  const [error, setError] = useState(null);

  async function change(checked) {
    setError(null);
    try {
      await fetchWrapper({ method: "PATCH", url: "assistant/web-search", body: { enabled: checked } });
      await revalidator.revalidate();
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <Stack spacing={1} sx={{ maxWidth: "40rem" }} component="section" aria-label="Web search">
      <Typography variant="h6" component="h3">
        Web search
      </Typography>
      <Typography sx={{ color: "text.secondary" }}>
        Lets the assistant look things up online, such as a company or a fund,
        instead of answering from memory, and link its sources. Claude models
        and Azure OpenAI models search through their provider; other models
        can&apos;t. The assistant is told never to put amounts or names from your
        budget in a search, and each search shows what it looked for.
        Providers charge for each search. Saved for everyone using this budget.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <FormControlLabel
        label="Search the web"
        control={<Switch checked={enabled} onChange={(event) => change(event.target.checked)} />}
      />
    </Stack>
  );
}
