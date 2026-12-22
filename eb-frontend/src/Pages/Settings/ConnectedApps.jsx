import { useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import {
  Alert,
  Button,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";

// Agents (Claude Code, ...) the user allowed to use the MCP server, with a
// way to take their access back. Revoking ends the refresh token at once; an
// access token already issued works until it expires (10 minutes). "Read
// only" marks an app whose changes were turned down on the consent page.
export function ConnectedApps() {
  const { grants } = useLoaderData();
  const revalidator = useRevalidator();
  const [error, setError] = useState(null);

  async function revoke(grant) {
    setError(null);
    try {
      await fetchWrapper({ method: "DELETE", url: `oauth/grants/${grant.id}` });
      await revalidator.revalidate();
    } catch (revokeError) {
      setError(revokeError.message);
    }
  }

  return (
    <Stack spacing={2} sx={{ maxWidth: "40rem" }}>
      <Typography sx={{ color: "text.secondary" }}>
        Apps you allowed to use your budget through the MCP server. To add
        Claude Code, run{" "}
        <code>
          claude mcp add --transport http budget {window.location.origin}/mcp
        </code>
        .
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {grants.length === 0 ? (
        <Typography>No apps are connected.</Typography>
      ) : (
        <List>
          {grants.map((grant) => (
            <ListItem
              key={grant.id}
              secondaryAction={
                <Button
                  color="error"
                  aria-label={`Revoke ${grant.clientName}`}
                  onClick={() => revoke(grant)}
                >
                  Revoke
                </Button>
              }
            >
              <ListItemText
                primary={grant.clientName}
                secondary={`${
                  grant.scopes.includes("budget:write")
                    ? "Reads and changes the budget"
                    : grant.readOnly
                      ? "Reads the budget (read only)"
                      : "Reads the budget"
                }. Connected ${DateTime.fromISO(
                  grant.createdAt,
                ).toLocaleString(DateTime.DATE_MED)}.`}
              />
            </ListItem>
          ))}
        </List>
      )}
    </Stack>
  );
}
