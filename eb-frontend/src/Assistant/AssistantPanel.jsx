// The budget assistant's chat panel (loaded lazily by AssistantHost).
// `useChat` (AI SDK) owns the conversation: it sends the messages, reads the
// stream and keeps the history in memory. MUI X Chat's `ChatBox` only renders
// it, through its controlled `messages` prop; its adapter forwards what the
// composer sends to `useChat` and hands MUI an empty stream, because the reply
// is already in `useChat`'s messages. The Material ChatBox has no stop button,
// so the send button slot becomes one while a reply is streaming.
// From 600px the panel is a drawer beside the page, below that a full-screen dialog.
import { AddComment, Close, Stop } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Dialog,
  Drawer,
  IconButton,
  Stack,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { DateTime } from "luxon";
import { useEffect, useMemo, useRef } from "react";
import { ChatBox, ChatComposerSendButton } from "#mui-x/chat";
import { LIST_VIEW_BREAKPOINT } from "../Hooks/useListView";
import { apiUrl, notifySignedOut } from "../utils/api";
import { tabId } from "../utils/tabId";
import { toMuiMessages } from "./toMuiMessages";

const DRAWER_WIDTH = 380;

// The whole conversation goes with every request, with the user's local date
const transport = new DefaultChatTransport({
  api: apiUrl("assistant/chat"),
  credentials: "include",
  headers: { "x-tab-id": tabId },
  body: () => ({ today: DateTime.now().toISODate() }),
  // An expired session opens the sign-in dialog, like any other API call
  fetch: async (input, init) => {
    const response = await fetch(input, init);
    if (response.status === 401) notifySignedOut();
    return response;
  },
});

// The backend's errors are JSON like { error: "..." }
const errorText = (error) => {
  try {
    return JSON.parse(error.message).error ?? error.message;
  } catch {
    return error.message;
  }
};

// sendMessage must return a stream; useChat already holds the reply
const emptyStream = () =>
  new ReadableStream({ start: (controller) => controller.close() });

function StopButton({ onStop }) {
  return (
    <IconButton aria-label="Stop" color="primary" onClick={onStop}>
      <Stop />
    </IconButton>
  );
}

export default function AssistantPanel({ open, onClose }) {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down(LIST_VIEW_BREAKPOINT));
  const chat = useChat({ transport });
  const isStreaming = chat.status === "submitted" || chat.status === "streaming";

  // The adapter is created once and reads the latest chat through a ref
  const chatRef = useRef(chat);
  useEffect(() => {
    chatRef.current = chat;
  });
  const adapter = useMemo(
    () => ({
      sendMessage: async ({ message, signal }) => {
        const text = message.parts
          .map((part) => (part.type === "text" ? part.text : ""))
          .join("");
        const onAbort = () => chatRef.current.stop();
        signal.addEventListener("abort", onAbort, { once: true });
        try {
          // A failed request doesn't reject: it sets chat.error, shown below
          await chatRef.current.sendMessage({ text });
        } finally {
          signal.removeEventListener("abort", onAbort);
        }
        return emptyStream();
      },
    }),
    [],
  );

  const messages = useMemo(
    () => toMuiMessages(chat.messages, isStreaming),
    [chat.messages, isStreaming],
  );
  const slots = useMemo(
    () => ({
      composerSendButton: isStreaming ? StopButton : ChatComposerSendButton,
    }),
    [isStreaming],
  );
  const slotProps = useMemo(
    () => (isStreaming ? { composerSendButton: { onStop: chat.stop } } : {}),
    [isStreaming, chat.stop],
  );

  const newChat = () => {
    chat.stop();
    chat.setMessages([]);
    chat.clearError();
  };

  const content = (
    <Box
      sx={{ display: "flex", flexDirection: "column", flexGrow: 1, minHeight: 0 }}
    >
      <Stack
        direction="row"
        sx={{
          alignItems: "center",
          gap: 1,
          px: 2,
          py: 1,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Typography variant="h6" component="h2" sx={{ flexGrow: 1 }}>
          Assistant
        </Typography>
        <Button startIcon={<AddComment />} onClick={newChat}>
          New chat
        </Button>
        <IconButton aria-label="Close assistant" edge="end" onClick={onClose}>
          <Close />
        </IconButton>
      </Stack>
      <ChatBox
        adapter={adapter}
        messages={messages}
        slots={slots}
        slotProps={slotProps}
        features={{ attachments: false, conversationHeader: false }}
        sx={{ flexGrow: 1, minHeight: 0, border: 0 }}
      />
      {chat.error && (
        <Alert severity="error" onClose={() => chat.clearError()}>
          {errorText(chat.error)}
        </Alert>
      )}
    </Box>
  );

  if (isPhone) {
    return (
      <Dialog
        fullScreen
        keepMounted
        open={open}
        onClose={onClose}
        slotProps={{
          paper: {
            "aria-label": "Assistant",
            sx: { display: "flex", flexDirection: "column" },
          },
        }}
      >
        {content}
      </Dialog>
    );
  }
  // Persistent: the page beside it stays usable. The drawer's own box takes
  // the width in the layout; its paper is fixed, below the top bar.
  return (
    <Drawer
      variant="persistent"
      anchor="right"
      open={open}
      sx={{
        flexShrink: 0,
        width: open ? DRAWER_WIDTH : 0,
        transition: theme.transitions.create("width", {
          duration: theme.transitions.duration.shortest,
        }),
      }}
      slotProps={{
        paper: {
          role: "complementary",
          "aria-label": "Assistant",
          sx: { width: DRAWER_WIDTH, maxWidth: "100vw" },
        },
      }}
    >
      <Toolbar />
      {content}
    </Drawer>
  );
}
