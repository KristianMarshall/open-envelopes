// What the assistant's panel shows in the chat's place until the user agrees
// that their questions go to an AI service, which it names (the app stores ask
// for this too). Once for each service in a browser: agreedServices.js.
import { Lock, SmartToy } from "@mui/icons-material";
import { Box, Button, Stack, Typography } from "@mui/material";

/**
 * @param {object} props
 * @param {string} props.service - who gets the questions ("Microsoft Azure")
 * @param {() => void} props.onAgree
 * @param {() => void} props.onDecline
 */
export default function SendNotice({ service, onAgree, onDecline }) {
  return (
    <Box sx={{ flexGrow: 1, minHeight: 0, overflowY: "auto", display: "flex", p: 2 }}>
      <Stack data-tour="assistant-notice" sx={{ m: "auto", maxWidth: 420, gap: 2, p: 1 }}>
        <SmartToy color="primary" sx={{ fontSize: 40 }} />
        <Typography variant="h6" component="h3">
          Before you ask
        </Typography>
        <Typography>
          When you send a message, it goes to <strong>{service}</strong>, the AI service that writes the answers. So do
          any files you attach and the parts of your budget it needs to answer: names, amounts, notes.
        </Typography>
        <Typography>
          It can get things wrong, so check anything that matters. The flag under an answer reports a bad one.
        </Typography>
        <Stack direction="row" sx={{ gap: 1, color: "text.secondary" }}>
          <Lock fontSize="small" />
          <Typography variant="body2">Nothing is sent until you ask something.</Typography>
        </Stack>
        <Stack direction="row" sx={{ gap: 1 }}>
          <Button variant="contained" onClick={onAgree}>
            OK, let&apos;s go
          </Button>
          <Button onClick={onDecline}>Not now</Button>
        </Stack>
      </Stack>
    </Box>
  );
}
