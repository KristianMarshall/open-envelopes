// The budget assistant's chat panel (loaded lazily by AssistantHost).
// `useChat` (AI SDK) owns the conversation: it sends the messages, reads the
// stream and keeps the history in memory. MUI X Chat's `ChatBox` only renders
// it, through its controlled `messages` prop; its adapter forwards what the
// composer sends to `useChat` and hands MUI an empty stream, because the reply
// is already in `useChat`'s messages. The Material ChatBox has no stop button,
// so the send button slot becomes one while a reply is streaming.
// Changes wait for Approve or Deny on the tool's card: `useChat` posts the
// continuation itself once every approval in the last message is answered
// (the adapter forwards MUI's Approve and Deny to it), and the setting in the
// header menu ("Ask before changes") is saved on the server.
// From 600px the panel is a drawer beside the page, below that a full-screen dialog.
import { AddComment, Check, Close, Settings, Stop } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Dialog,
  Drawer,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithApprovalResponses,
} from "ai";
import { DateTime } from "luxon";
import { use, useEffect, useMemo, useRef, useState } from "react";
import { ChatBox, ChatComposerSendButton } from "#mui-x/chat";
import { StateContext } from "../Context";
import { LIST_VIEW_BREAKPOINT } from "../Hooks/useListView";
import { apiUrl, fetchWrapper, notifySignedOut } from "../utils/api";
import { tabId } from "../utils/tabId";
import { toMuiMessages } from "./toMuiMessages";
import useAssistantUndo from "./useAssistantUndo";

const DRAWER_WIDTH = 380;

// A change's card keeps the raw arguments collapsed: its title says it
const messageContent = {
  partProps: {
    tool: {
      defaultExpanded: {
        "*": (ownerState) => (ownerState.section === "input" ? false : undefined),
      },
    },
  },
};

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
  const { setSnackbar } = use(StateContext);
  const chat = useChat({
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  useAssistantUndo(chat.messages);

  // The "Ask before changes" setting (kept on the server)
  const [askFirst, setAskFirst] = useState(true);
  const [menuAnchor, setMenuAnchor] = useState(null);
  useEffect(() => {
    fetchWrapper({ url: "assistant" })
      .then((assistant) => setAskFirst(assistant.approval !== "allow"))
      .catch(() => {}); // the default stays; the chat itself reports problems
  }, []);
  const toggleAskFirst = async () => {
    const next = !askFirst;
    setMenuAnchor(null);
    try {
      await fetchWrapper({
        method: "PATCH",
        url: "assistant/settings",
        body: { approval: next ? "ask" : "allow" },
      });
      setAskFirst(next);
    } catch (error) {
      setSnackbar({ severity: "error", children: error.message });
    }
  };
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
      addToolApprovalResponse: async ({ id, approved, reason }) => {
        await chatRef.current.addToolApprovalResponse({ id, approved, reason });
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
    () => ({
      messageContent,
      ...(isStreaming ? { composerSendButton: { onStop: chat.stop } } : {}),
    }),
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
        <IconButton
          aria-label="Assistant settings"
          aria-haspopup="menu"
          onClick={(event) => setMenuAnchor(event.currentTarget)}
        >
          <Settings />
        </IconButton>
        <Menu
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={() => setMenuAnchor(null)}
        >
          <MenuItem
            role="menuitemcheckbox"
            aria-checked={askFirst}
            onClick={toggleAskFirst}
          >
            <ListItemIcon>{askFirst && <Check />}</ListItemIcon>
            Ask before changes
          </MenuItem>
        </Menu>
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
