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
// The composer has a model picker (several models can be set up in Settings)
// and the header shows the conversation's tokens and estimated cost, from the
// usage each reply carries in its metadata (see usage.js).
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
import { createContext, use, useEffect, useMemo, useRef, useState } from "react";
import {
  ChatBox,
  ChatComposerSendButton,
  ChatComposerToolbar,
  ChatMessageContent,
  ReasoningPart,
  useMessageContext,
} from "#mui-x/chat";
import { StateContext } from "../Context";
import { LIST_VIEW_BREAKPOINT } from "../Hooks/useListView";
import { apiUrl, fetchWrapper, notifySignedOut } from "../utils/api";
import { tabId } from "../utils/tabId";
import ModelPicker from "./ModelPicker";
import { storedModelID, storeModelID } from "./modelChoice";
import { reasoningTitle } from "./reasoningTitle";
import { toMuiMessages } from "./toMuiMessages";
import useAssistantUndo from "./useAssistantUndo";
import {
  clampAssistantDrawerWidth,
  maxAssistantDrawerWidth,
  MIN_ASSISTANT_DRAWER_WIDTH,
  readAssistantDrawerWidth,
  storeAssistantDrawerWidth,
} from "./assistantDrawerWidth";
import {
  conversationTotals,
  formatCost,
  formatTokens,
} from "./usage";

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

const ReasoningRoot = (props) => (
  <Box
    component="details"
    {...props}
    sx={{ my: 0.5, fontSize: "caption.fontSize" }}
  />
);

const ReasoningSummary = ({ children, title, ...props }) => (
  <Box
    component="summary"
    {...props}
    title={title}
    sx={{
      display: "inline-flex",
      alignItems: "center",
      gap: 0.625,
      maxWidth: "100%",
      py: 0.25,
      color: "text.secondary",
      cursor: "pointer",
      userSelect: "none",
      listStyleType: "none",
      "&::-webkit-details-marker, &::marker": { display: "none" },
      "&::after": {
        content: '""',
        display: "inline-block",
        width: 5,
        height: 5,
        borderRight: "1.25px solid currentColor",
        borderBottom: "1.25px solid currentColor",
        transform: "rotate(-45deg)",
        transition: "transform 150ms ease",
        flexShrink: 0,
        ml: 0.25,
        opacity: 0.7,
      },
      "details[open] > &::after": { transform: "rotate(45deg)" },
      "&:hover::after": { opacity: 1 },
    }}
  >
    <Box
      component="span"
      sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
    >
      {title || children}
    </Box>
  </Box>
);

const ReasoningContent = (props) => (
  <Box
    component="div"
    {...props}
    sx={{
      mt: 0.5,
      ml: 1,
      pl: 1.25,
      borderLeft: 1,
      borderColor: "divider",
      fontSize: "body2.fontSize",
      color: "text.secondary",
      whiteSpace: "pre-wrap",
      lineHeight: 1.6,
    }}
  />
);

const partRenderers = {
  reasoning: ({ part, ...props }) => (
    <ReasoningPart
      {...props}
      part={part}
      slots={{ root: ReasoningRoot, summary: ReasoningSummary, content: ReasoningContent }}
      slotProps={{ summary: { title: reasoningTitle(part.text) } }}
    />
  ),
};

// The whole conversation goes with every request, with the user's local date
const transport = new DefaultChatTransport({
  api: apiUrl("assistant/chat"),
  credentials: "include",
  headers: { "x-tab-id": tabId },
  body: () => ({ today: DateTime.now().toISODate(), modelID: storedModelID() }),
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

// The composer's button row with the model picker before the send button
function ComposerToolbar({ models, modelID, onModelChange, children, ...props }) {
  return (
    <ChatComposerToolbar {...props}>
      <ModelPicker models={models} value={modelID} onChange={onModelChange} />
      {children}
    </ChatComposerToolbar>
  );
}

// The usage of each reply by message ID, from useChat's messages: MUI's own
// copy of a message doesn't carry its metadata
const UsageContext = createContext({});

// A reply's bubble with its token counts under it (the grid's free "error" row)
function MessageContentWithUsage(props) {
  const usage = use(UsageContext)[useMessageContext().messageId];
  return (
    <>
      <ChatMessageContent {...props} />
      {usage && (
        <Typography
          variant="caption"
          sx={{ gridArea: "error", color: "text.secondary", px: 0.5 }}
        >
          {formatTokens(usage)}
        </Typography>
      )}
    </>
  );
}

export default function AssistantPanel({ open, onClose }) {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down(LIST_VIEW_BREAKPOINT));
  const [drawerWidth, setDrawerWidth] = useState(readAssistantDrawerWidth);
  const drawerWidthRef = useRef(drawerWidth);
  const resizeStartRef = useRef(null);
  const { setSnackbar } = use(StateContext);
  const chat = useChat({
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  useAssistantUndo(chat.messages);

  // The "Ask before changes" setting (kept on the server) and the models
  // (fetched whenever the panel opens: Settings may have changed them)
  const [askFirst, setAskFirst] = useState(true);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [models, setModels] = useState([]);
  const [choice, setChoice] = useState(storedModelID);
  useEffect(() => {
    if (!open) return;
    fetchWrapper({ url: "assistant" })
      .then((assistant) => {
        setAskFirst(assistant.approval !== "allow");
        setModels(assistant.models);
      })
      .catch(() => {}); // the default stays; the chat itself reports problems
  }, [open]);
  // The remembered model if it still exists, else the first (the default)
  const modelID = models.some((model) => model.id === choice)
    ? choice
    : (models[0]?.id ?? "");
  const changeModel = (newID) => {
    storeModelID(newID);
    setChoice(newID);
  };
  const usageByMessage = useMemo(
    () =>
      Object.fromEntries(
        chat.messages
          .filter((message) => message.metadata?.usage)
          .map((message) => [message.id, message.metadata.usage]),
      ),
    [chat.messages],
  );
  const totals = useMemo(
    () => conversationTotals(chat.messages, models),
    [chat.messages, models],
  );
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

  const updateDrawerWidth = (width) => {
    const nextWidth = clampAssistantDrawerWidth(width, window.innerWidth);
    drawerWidthRef.current = nextWidth;
    setDrawerWidth(nextWidth);
  };
  const startDrawerResize = (event) => {
    if (event.button !== 0) return;
    resizeStartRef.current = {
      pointerX: event.clientX,
      width: clampAssistantDrawerWidth(drawerWidthRef.current, window.innerWidth),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const moveDrawerResize = (event) => {
    if (!resizeStartRef.current) return;
    updateDrawerWidth(
      resizeStartRef.current.width + resizeStartRef.current.pointerX - event.clientX,
    );
  };
  const finishDrawerResize = () => {
    if (!resizeStartRef.current) return;
    resizeStartRef.current = null;
    storeAssistantDrawerWidth(drawerWidthRef.current);
  };
  const resizeDrawerByKeyboard = (event) => {
    const step = event.shiftKey ? 64 : 16;
    const width = clampAssistantDrawerWidth(drawerWidthRef.current, window.innerWidth);
    let nextWidth;
    switch (event.key) {
      case "ArrowLeft":
        nextWidth = width + step;
        break;
      case "ArrowRight":
        nextWidth = width - step;
        break;
      case "Home":
        nextWidth = MIN_ASSISTANT_DRAWER_WIDTH;
        break;
      case "End":
        nextWidth = maxAssistantDrawerWidth(window.innerWidth);
        break;
      default:
        return;
    }
    event.preventDefault();
    updateDrawerWidth(nextWidth);
    storeAssistantDrawerWidth(drawerWidthRef.current);
  };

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
      composerToolbar: ComposerToolbar,
      messageContent: MessageContentWithUsage,
    }),
    [isStreaming],
  );
  const slotProps = useMemo(
    () => ({
      messageContent,
      composerToolbar: { models, modelID, onModelChange: changeModel },
      ...(isStreaming ? { composerSendButton: { onStop: chat.stop } } : {}),
    }),
    [isStreaming, chat.stop, models, modelID],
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
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h6" component="h2">
            Assistant
          </Typography>
          {totals && (
            <Typography
              variant="caption"
              aria-label="Conversation usage"
              sx={{ color: "text.secondary" }}
            >
              {formatTokens(totals)}
              {totals.cost !== null && ` · ${formatCost(totals.cost)}`}
            </Typography>
          )}
        </Box>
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
      <UsageContext value={usageByMessage}>
        <ChatBox
          adapter={adapter}
          messages={messages}
          partRenderers={partRenderers}
          slots={slots}
          slotProps={slotProps}
          features={{ attachments: false, conversationHeader: false }}
          sx={{ flexGrow: 1, minHeight: 0, border: 0 }}
        />
      </UsageContext>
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
        width: open ? `min(${drawerWidth}px, 80vw)` : 0,
        transition: theme.transitions.create("width", {
          duration: theme.transitions.duration.shortest,
        }),
      }}
      slotProps={{
        paper: {
          role: "complementary",
          "aria-label": "Assistant",
          sx: { width: drawerWidth, maxWidth: "80vw" },
        },
      }}
    >
      <Toolbar />
      <Box sx={{ display: "flex", flexGrow: 1, minHeight: 0, minWidth: 0 }}>
        <Box
          role="separator"
          aria-label="Resize assistant panel"
          aria-orientation="vertical"
          aria-valuemin={MIN_ASSISTANT_DRAWER_WIDTH}
          aria-valuemax={maxAssistantDrawerWidth(window.innerWidth)}
          aria-valuenow={clampAssistantDrawerWidth(drawerWidth, window.innerWidth)}
          tabIndex={0}
          onPointerDown={startDrawerResize}
          onPointerMove={moveDrawerResize}
          onPointerUp={finishDrawerResize}
          onPointerCancel={finishDrawerResize}
          onKeyDown={resizeDrawerByKeyboard}
          sx={{
            display: "flex",
            flex: "0 0 12px",
            alignItems: "center",
            justifyContent: "center",
            borderRight: 1,
            borderColor: "divider",
            cursor: "col-resize",
            touchAction: "none",
            userSelect: "none",
            "&::after": {
              width: 2,
              height: 36,
              borderRadius: 1,
              bgcolor: "text.disabled",
              content: '""',
            },
            "&:hover::after, &:focus-visible::after": {
              height: 48,
              bgcolor: "primary.main",
            },
            "&:focus-visible": {
              outline: "2px solid",
              outlineColor: "primary.main",
              outlineOffset: -2,
            },
          }}
        />
        {content}
      </Box>
    </Drawer>
  );
}
