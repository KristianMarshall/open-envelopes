import { useState } from "react";
import { useRevalidator } from "react-router";
import {
  Alert,
  Button,
  Chip,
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
// edited (kind, text and whether the household shares it) and deleted here.
// A note is the household's (every member's assistant sees it; any member can
// change it) or the user's own. The assistant adds notes itself (its remember
// tool); `memory` is { enabled, notes } from GET /api/assistant/memory.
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
        Household notes are about the budget and everyone in it sees them;
        personal ones are only for you.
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
                <ListItemText
                  primary={note.memoryText}
                  secondary={<NoteDetails note={note} />}
                  slotProps={{ secondary: { component: "div" } }}
                  sx={{ pr: 16 }}
                />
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

// A note's chip (Household or Personal), its kind and who added a household one
function NoteDetails({ note }) {
  const author = note.mine ? "you" : (note.addedBy ?? "a removed user");
  return (
    <Stack direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap", mt: 0.5 }}>
      <Chip size="small" variant="outlined" label={note.memoryShared ? "Household" : "Personal"} />
      <span>{note.memoryShared ? `${note.memoryKind} · Added by ${author}` : note.memoryKind}</span>
    </Stack>
  );
}

// Edits one note's kind, text and sharing; mounted only while open, so it
// starts fresh. Making a note personal makes it the user's (the backend does it)
function NoteDialog({ note, onClose, onSave }) {
  const [kind, setKind] = useState(note.memoryKind);
  const [text, setText] = useState(note.memoryText);
  const [shared, setShared] = useState(note.memoryShared);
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
          <FormControlLabel
            label="Share with the household"
            control={<Switch checked={shared} onChange={(event) => setShared(event.target.checked)} />}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          disabled={empty}
          onClick={() => onSave({ memoryKind: kind, memoryText: text, memoryShared: shared })}
        >
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
