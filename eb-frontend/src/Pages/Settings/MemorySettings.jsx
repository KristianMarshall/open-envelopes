import { useState } from "react";
import { useRevalidator } from "react-router";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { fetchWrapper } from "../../utils/api";

const KINDS = ["preference", "decision", "goal", "fact"];
const TEXT_MAX = 500;

// The budget assistant's memory (the "Memory" section of Settings > Assistant):
// the switch that turns it on or off, and the notes it has kept, which can be
// edited (kind and text) and deleted here. The assistant adds notes itself
// (its remember tool); `memory` is { enabled, notes } from GET /api/assistant/memory.
export function MemorySettings({ memory }) {
  const revalidator = useRevalidator();
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);

  // Runs a request, then reloads the list; a failure shows as an alert
  async function change(request) {
    setError(null);
    try {
      await fetchWrapper(request);
      await revalidator.revalidate();
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    }
  }

  return (
    <Stack spacing={1} sx={{ maxWidth: "40rem" }} component="section" aria-label="Memory">
      <Typography variant="h6" component="h3">
        Memory
      </Typography>
      <Typography sx={{ color: "text.secondary" }}>
        Short notes the assistant keeps about how you budget, so you don't have
        to repeat yourself. They go to the model provider with every chat.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <FormControlLabel
        label="Remember things about how I budget"
        control={
          <Switch
            checked={memory.enabled}
            onChange={(event) =>
              change({ method: "PATCH", url: "assistant/memory", body: { enabled: event.target.checked } })
            }
          />
        }
      />
      {memory.enabled &&
        (memory.notes.length === 0 ? (
          <Typography>No notes yet.</Typography>
        ) : (
          <List aria-label="Notes">
            {memory.notes.map((note) => (
              <ListItem
                key={note.memoryID}
                sx={{ alignItems: "flex-start", gap: 1 }}
                secondaryAction={
                  <Stack direction="row">
                    <Button aria-label={`Edit note: ${note.memoryText}`} onClick={() => setEditing(note)}>
                      Edit
                    </Button>
                    <Button
                      color="error"
                      aria-label={`Delete note: ${note.memoryText}`}
                      onClick={() => change({ method: "DELETE", url: `assistant/memory/${note.memoryID}` })}
                    >
                      Delete
                    </Button>
                  </Stack>
                }
              >
                <ListItemText primary={note.memoryText} secondary={note.memoryKind} sx={{ pr: 16 }} />
              </ListItem>
            ))}
          </List>
        ))}
      {editing && (
        <NoteDialog
          note={editing}
          onClose={() => setEditing(null)}
          onSave={async (body) => {
            const saved = await change({ method: "PATCH", url: `assistant/memory/${editing.memoryID}`, body });
            if (saved) setEditing(null);
          }}
        />
      )}
    </Stack>
  );
}

// Edits one note's kind and text; mounted only while open, so it starts fresh
function NoteDialog({ note, onClose, onSave }) {
  const [kind, setKind] = useState(note.memoryKind);
  const [text, setText] = useState(note.memoryText);
  const empty = text.trim() === "";

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Edit note</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField select label="Kind" value={kind} onChange={(event) => setKind(event.target.value)}>
            {KINDS.map((option) => (
              <MenuItem key={option} value={option}>
                {option}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="Note"
            multiline
            minRows={2}
            value={text}
            error={empty}
            helperText={`${text.length} / ${TEXT_MAX}`}
            onChange={(event) => setText(event.target.value)}
            slotProps={{ htmlInput: { maxLength: TEXT_MAX } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button disabled={empty} onClick={() => onSave({ memoryKind: kind, memoryText: text })}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
