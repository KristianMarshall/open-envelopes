// The "Suggested transactions" section of Settings > Display and updates, saved
// for the whole household (/api/suggestion, read by displayLoader): how far
// ahead Transactions suggests what comes back regularly, and what was answered
// with "Never suggest this" (docs/features/suggested-transactions.md).
import {
  Alert,
  Box,
  Button,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import { fetchWrapper } from "../../utils/api";

const CHOICES = [
  { daysAhead: 0, label: "Off" },
  { daysAhead: 7, label: "1 week ahead" },
  { daysAhead: 14, label: "2 weeks ahead" },
  { daysAhead: 30, label: "1 month ahead" },
];

export default function SuggestionsSection() {
  const revalidator = useRevalidator();
  const { daysAhead, refusals } = useLoaderData();
  const [error, setError] = useState(null);
  const never = refusals.filter((one) => one.suggestionDate === null);

  const save = async (request) => {
    setError(null);
    try {
      await fetchWrapper(request);
      await revalidator.revalidate();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  return (
    <Stack spacing={1} component="section" aria-label="Suggested transactions">
      <Typography variant="h6" component="h3">
        Suggested transactions
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <TextField
        select
        label="Suggest what comes back regularly"
        value={daysAhead}
        onChange={(event) =>
          save({
            method: "PATCH",
            url: "suggestion",
            body: { daysAhead: event.target.value },
          })
        }
        helperText="Bills, subscriptions and the pay, found in your past transactions. They wait at the top of Transactions, to add or leave out. Saved for everyone using this budget."
      >
        {CHOICES.map((choice) => (
          <MenuItem key={choice.daysAhead} value={choice.daysAhead}>
            {choice.label}
          </MenuItem>
        ))}
      </TextField>
      {never.length > 0 && (
        <Box
          component="ul"
          aria-label="Never suggested"
          sx={{ listStyle: "none", m: 0, p: 0 }}
        >
          {never.map(({ suggestionKey, suggestionName }) => (
            <Box
              key={suggestionKey}
              component="li"
              sx={{ display: "flex", alignItems: "center", gap: 1 }}
            >
              <Typography variant="body2" noWrap sx={{ flexGrow: 1 }}>
                {suggestionName} is never suggested
              </Typography>
              <Button
                size="small"
                aria-label={`Suggest ${suggestionName} again`}
                sx={{ flexShrink: 0 }}
                onClick={() =>
                  save({
                    method: "DELETE",
                    url: "suggestion/refusal",
                    body: { suggestionKey, suggestionDate: null },
                  })
                }
              >
                Suggest again
              </Button>
            </Box>
          ))}
        </Box>
      )}
    </Stack>
  );
}
