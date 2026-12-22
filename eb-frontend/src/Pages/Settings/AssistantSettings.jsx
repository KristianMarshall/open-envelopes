import SettingsColumns, { SettingsBlock } from "./SettingsColumns";
import { useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  List,
  ListItem,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import { fetchWrapper } from "../../utils/api";
import { MemorySettings } from "./MemorySettings";
import { WebSearchSettings } from "./WebSearchSettings";
import ProviderDialog from "./ProviderDialog";

// The budget assistant's providers and the models each offers (the chat
// panel's model picker lists them). The server's own provider, from its .env,
// is listed read-only. Keys are write-only: only "•••• last4" is shown.
export function AssistantSettings() {
  const { providers, canStoreKeys, memory, webSearch } = useLoaderData();
  const revalidator = useRevalidator();
  const [error, setError] = useState(null);
  // undefined: closed, null: a new provider, else the provider being edited
  const [dialogProvider, setDialogProvider] = useState(undefined);
  const [deleting, setDeleting] = useState(null);

  async function saved() {
    setDialogProvider(undefined);
    await revalidator.revalidate();
  }

  async function remove() {
    setError(null);
    try {
      await fetchWrapper({
        method: "DELETE",
        url: `assistant/providers/${deleting.providerID}`,
      });
      setDeleting(null);
      await revalidator.revalidate();
    } catch (deleteError) {
      setDeleting(null);
      setError(deleteError.message);
    }
  }

  return (
    <SettingsColumns width="40rem">
      <SettingsBlock column="left">
        <Typography sx={{ color: "text.secondary" }}>
          The providers and models the budget assistant can use. Keys are stored
          encrypted and never shown again.
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        <Button variant="outlined" sx={{ alignSelf: "flex-start" }} onClick={() => setDialogProvider(null)}>
          Add provider
        </Button>
        {providers.length === 0 ? (
          <Typography>No providers are set up.</Typography>
        ) : (
          <List>
            {providers.map((provider) => (
              <ListItem
                key={provider.providerID}
                sx={{ alignItems: "flex-start", gap: 1 }}
                secondaryAction={
                  provider.readOnly ? null : (
                    <Stack direction="row">
                      <Button aria-label={`Edit ${provider.providerName}`} onClick={() => setDialogProvider(provider)}>
                        Edit
                      </Button>
                      <Button color="error" aria-label={`Delete ${provider.providerName}`} onClick={() => setDeleting(provider)}>
                        Delete
                      </Button>
                    </Stack>
                  )
                }
              >
                <ListItemText
                  primary={provider.providerName}
                  secondary={
                    <>
                      {provider.providerKind === "anthropic" ? "Anthropic" : "OpenAI-compatible"}
                      {provider.providerBaseURL && ` · ${provider.providerBaseURL}`}
                      {` · ${provider.hasKey ? (provider.providerKeyLast4 ? `Key •••• ${provider.providerKeyLast4}` : "Key set") : "No key"}`}
                      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5, mt: 0.5 }} component="span">
                        {provider.models.map((model) => (
                          <Chip key={model.modelID} size="small" label={model.modelLabel} />
                        ))}
                      </Stack>
                    </>
                  }
                  slotProps={{ secondary: { component: "div" } }}
                  sx={{ pr: provider.readOnly ? 0 : 14 }}
                />
              </ListItem>
            ))}
          </List>
        )}
      </SettingsBlock>
      <SettingsBlock column="right">
          <WebSearchSettings enabled={webSearch} />
          <MemorySettings memory={memory} />
      </SettingsBlock>
      {dialogProvider !== undefined && (
        <ProviderDialog
          provider={dialogProvider}
          canStoreKeys={canStoreKeys}
          onClose={() => setDialogProvider(undefined)}
          onSaved={saved}
        />
      )}
      <Dialog open={deleting !== null} onClose={() => setDeleting(null)}>
        <DialogTitle>Delete provider</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Delete {deleting?.providerName}, its models and its stored key?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button color="error" onClick={remove}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </SettingsColumns>
  );
}
