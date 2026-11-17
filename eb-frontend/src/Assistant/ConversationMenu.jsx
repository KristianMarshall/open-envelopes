// The assistant panel's list of saved conversations, a popover from the
// header: open one, rename it or delete it. (MUI X Chat's own conversation
// list is a side pane with no rename or delete, too wide for the drawer.)
// It fetches the list whenever it opens, so it is never out of date.
// `onOpen(id)` shows a conversation, `onDeleted(id)` tells the panel one is
// gone (it starts a new chat if that was the open one).
import { Delete, Edit } from "@mui/icons-material";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Popover,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { DateTime } from "luxon";
import { useEffect, useState } from "react";
import { fetchWrapper } from "../utils/api";

const conversationUrl = (id) => `assistant/conversations/${encodeURIComponent(id)}`;

function RenameDialog({ conversation, onClose, onSaved }) {
  const [title, setTitle] = useState(conversation.title);
  const [error, setError] = useState();
  const save = async () => {
    try {
      const saved = await fetchWrapper({
        method: "PATCH",
        url: conversationUrl(conversation.id),
        body: { title },
      });
      onSaved(saved);
    } catch (caught) {
      setError(caught.message);
    }
  };
  return (
    <Dialog open fullWidth maxWidth="xs" onClose={onClose}>
      <DialogTitle>Rename conversation</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          margin="dense"
          label="Title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && save()}
          slotProps={{ htmlInput: { maxLength: 100 } }}
        />
        {error && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={title.trim() === ""}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function ConversationMenu({
  anchorEl,
  onClose,
  currentID,
  onOpen,
  onDeleted,
}) {
  const [conversations, setConversations] = useState();
  const [error, setError] = useState();
  const [renaming, setRenaming] = useState();
  const open = Boolean(anchorEl);

  useEffect(() => {
    if (!open) return;
    fetchWrapper({ url: "assistant/conversations" })
      .then(setConversations)
      .catch((caught) => setError(caught.message));
  }, [open]);

  const remove = async (conversation) => {
    try {
      await fetchWrapper({
        method: "DELETE",
        url: conversationUrl(conversation.id),
      });
      setConversations((list) => list.filter((one) => one.id !== conversation.id));
      onDeleted(conversation.id);
    } catch (caught) {
      setError(caught.message);
    }
  };

  return (
    <>
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={onClose}
        slotProps={{
          paper: { "aria-label": "Conversations", sx: { width: 340, maxWidth: "95vw" } },
        }}
      >
        {error && <Alert severity="error">{error}</Alert>}
        {conversations?.length === 0 && (
          <Typography sx={{ p: 2, color: "text.secondary" }}>
            No saved conversations yet.
          </Typography>
        )}
        <List dense aria-label="Saved conversations">
          {conversations?.map((conversation) => (
            <Stack
              key={conversation.id}
              direction="row"
              component="li"
              sx={{ alignItems: "center" }}
            >
              <ListItemButton
                selected={conversation.id === currentID}
                onClick={() => onOpen(conversation.id)}
                sx={{ minWidth: 0 }}
              >
                <ListItemText
                  primary={conversation.title}
                  secondary={DateTime.fromISO(conversation.updated).toLocaleString(
                    // Like the app's dates ("Mon, 16 Nov 2026"), with the time
                    DateTime.DATETIME_MED_WITH_WEEKDAY,
                  )}
                  slotProps={{ primary: { noWrap: true } }}
                />
              </ListItemButton>
              <IconButton
                aria-label={`Rename ${conversation.title}`}
                size="small"
                onClick={() => setRenaming(conversation)}
              >
                <Edit fontSize="small" />
              </IconButton>
              <IconButton
                aria-label={`Delete ${conversation.title}`}
                size="small"
                edge="end"
                onClick={() => remove(conversation)}
              >
                <Delete fontSize="small" />
              </IconButton>
            </Stack>
          ))}
        </List>
      </Popover>
      {renaming && (
        <RenameDialog
          conversation={renaming}
          onClose={() => setRenaming(undefined)}
          onSaved={({ id, title }) => {
            setConversations((list) =>
              list.map((one) => (one.id === id ? { ...one, title } : one)),
            );
            setRenaming(undefined);
          }}
        />
      )}
    </>
  );
}
