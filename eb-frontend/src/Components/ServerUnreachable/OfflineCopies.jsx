// The "Can't reach the server" screen's list of this device's backup copies
// (Backups/deviceCopies.js), each with Save to a file. It reads only the
// browser's own storage, so it works with the server gone and without
// signing in: the copies are encrypted with the household's passphrase.
import { useEffect, useState } from "react";
import { Alert, Button, List, ListItem, ListItemText, Stack, Typography } from "@mui/material";
import { copiesSupported, heldCopies, saveCopyToFile } from "../../Backups/deviceCopies";
import { backupTime, copyGroups } from "../../Backups/deviceCopiesRules";
import { whenText } from "../../Pages/Settings/updatesText";

export default function OfflineCopies() {
  const supported = copiesSupported();
  // null while reading the storage
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!supported) return;
    let current = true;
    heldCopies().then(
      (held) => current && setGroups(copyGroups(held)),
      (readError) => current && setError(readError.message),
    );
    return () => {
      current = false;
    };
  }, [supported]);

  // A browser that can't keep copies has none to show
  if (!supported) return null;

  return (
    <Stack spacing={1} component="section" aria-label="Backups on this device">
      <Typography variant="h6" component="h2">
        Backups on this device
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {groups?.length === 0 && <Typography>This device has no backup copies.</Typography>}
      {groups?.length > 0 && (
        <>
          <Typography sx={{ color: "text.secondary" }}>
            They are encrypted with your household&apos;s backup passphrase. Save one to a file to keep
            it somewhere safe. It can be restored in Settings &gt; Backups, or on a new install&apos;s
            sign-in screen with Restore a backup instead.
          </Typography>
          {groups.map((group) => (
            <Stack key={group.installID} spacing={0.5}>
              {groups.length > 1 && <Typography variant="subtitle2">{group.title}</Typography>}
              <List dense disablePadding aria-label={`Copies of ${group.title.toLowerCase()}`}>
                {group.files.map((name) => (
                  <CopyRow key={name} installID={group.installID} name={name} onError={setError} />
                ))}
              </List>
            </Stack>
          ))}
        </>
      )}
    </Stack>
  );
}

function CopyRow({ installID, name, onError }) {
  const time = backupTime(name, []);
  const when = time ? whenText(time) : name;
  return (
    <ListItem
      disableGutters
      sx={{ pr: 16 }}
      secondaryAction={
        <Button
          aria-label={`Save the copy from ${when} to a file`}
          onClick={() => saveCopyToFile(installID, name).catch((saveError) => onError(saveError.message))}
        >
          Save to a file
        </Button>
      }
    >
      <ListItemText primary={when} />
    </ListItem>
  );
}
