// The budget assistant's chat panel (loaded lazily by AssistantHost).
// `useChat` (AI SDK) owns the conversation: it sends the messages, reads the
// stream and keeps the history in memory. MUI X Chat's `ChatBox` only renders
// it, through its controlled `messages` prop; its adapter forwards what the
// composer sends to `useChat` and hands MUI an empty stream, because the reply
// is already in `useChat`'s messages. The Material ChatBox has no stop button,
// so the send button slot becomes one while a reply is streaming.
// Browser tools (open a page, set a grid's view, draw a chart; browserTools.js)
// have no server side: `onToolCall` runs them here and adds the output, and
// `useChat` then continues the conversation like it does after an approval.
// Every request says which page the user is on and how the panel sits beside
// it (pageContext.js); read_screen reads the open page's grid.
// Changes wait for Approve or Deny on the tool's card: `useChat` posts the
// continuation itself once every approval in the last message is answered
// (the adapter forwards MUI's Approve and Deny to it), and the setting in the
// header menu ("Ask before changes") is saved on the server. With several
// changes waiting, ApproveAllBar answers them all at once.
// A question the assistant asks (ask_question) waits for a tap on its card
// (QuestionPartRenderer), which is the call's output; typing a message answers
// it too (the backend's modelHistory.js closes the call).
// Before the first message goes to an AI service, SendNotice takes the chat's
// place and asks (agreedServices.js); a model from a service not agreed to yet
// is only switched to after its OK. The flag under a reply reports it
// (Components/Feedback).
// The composer has a model picker (several models can be set up in Settings)
// and the header shows the conversation's tokens and estimated cost, from the
// usage each reply carries in its metadata (see usage.js).
// The conversation is saved on the server after each reply; the open one's ID
// is kept in localStorage, so a reload reopens it, and the header's history
// button lists the saved ones (ConversationMenu). Switching makes `useChat` a
// new chat (its `id` changes) that starts from the saved messages.
// CSV files can be attached, and images with a model that has vision (also
// pasted: PasteImagesTextArea); the adapter shrinks images and uploads
// everything before sending.
// From 600px the panel is a drawer beside the page (resizable, at most 60% of
// the window), below that a full-screen dialog.
import { AddComment, Check, Close, FlagOutlined, History, Settings, Stop } from "@mui/icons-material";
import {
  Alert,
  Box,
  Dialog,
  Drawer,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useChat } from "@ai-sdk/react";
import packageInfo from "../../package.json";
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  lastAssistantMessageIsCompleteWithToolCalls,
} from "ai";
import { DateTime } from "luxon";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useRevalidator, useRouteLoaderData } from "react-router";
import {
  ChatBox,
  chatComposerClasses,
  ChatComposerSendButton,
  ChatComposerToolbar,
  ChatMessageContent,
  useComposerContext,
  useMessageContext,
} from "#mui-x/chat";
import useFeedback from "../Components/Feedback/useFeedback";
import { StateContext } from "../Context";
import { LIST_VIEW_BREAKPOINT } from "../Hooks/useListView";
import { routeIds } from "../Routes/routes";
import usePageMediaQuery from "../Hooks/usePageMediaQuery";
import { apiUrl, fetchOrUnreachable, fetchWrapper, notifySignedOut, unreachableError } from "../utils/api";
import { isUnreachableAnswer } from "../utils/unreachable";
import { tabId } from "../utils/tabId";
import { countLimit } from "../utils/countLimit";
import { LIMITS, refusedKind } from "../utils/limits";
import { agreedServices, agreeToService } from "./agreedServices";
import { AnswerContext } from "./answerContext";
import ApproveAllBar from "./ApproveAllBar";
import { isBrowserTool, runBrowserTool } from "./browserTools";
import ChartPartRenderer from "./ChartPartRenderer";
import ConversationMenu from "./ConversationMenu";
import {
  newConversationID,
  storedConversationID,
  storeConversationID,
} from "./conversationChoice";
import ModelPicker from "./ModelPicker";
import { pageContext } from "./pageContext";
import PasteImagesTextArea from "./PasteImagesTextArea";
import { storedModelID, storeModelID } from "./modelChoice";
import { toMuiMessages } from "./toMuiMessages";
import useAssistantTour from "./useAssistantTour";
import useAssistantUndo from "./useAssistantUndo";
import { waitingApprovals } from "./waitingApprovals";
import {
  MAX_DRAWER_VW,
  publishAssistantDrawerWidth,
  readAssistantDrawerWidth,
} from "./assistantDrawerWidth";
import DrawerResizeHandle from "./DrawerResizeHandle";
import ImagePartRenderer from "./ImagePartRenderer";
import QuestionPartRenderer from "./QuestionPartRenderer";
import ReasoningPartRenderer from "./ReasoningPartRenderer";
import SendNotice from "./SendNotice";
import SourcesPartRenderer from "./SourcesPartRenderer";
import { IMAGE_TYPES, shrinkImages } from "./shrinkImage";
import { CSV_TYPES, uploadAttachment } from "./uploadAttachment";
import {
  conversationTotals,
  countSearches,
  formatCost,
  formatTokens,
} from "./usage";

// A tool card stays closed until its title is clicked (MUI would open it
// while the call arrives and leave it open), except while it waits for
// Approve (its buttons) and when the call failed (its error line); its
// arguments and result stay collapsed in it (MUI would open the result of a
// call that just finished). A long title wraps. The card that waits is marked
// for the assistant's tour (tours.js).
const OPEN_TOOL_STATES = ["approval-requested", "output-error"];
const messageContent = {
  partProps: {
    tool: {
      defaultExpanded: {
        "*": (ownerState) =>
          ownerState.section ? false : OPEN_TOOL_STATES.includes(ownerState.state),
      },
      slotProps: {
        root: ({ state }) =>
          state === "approval-requested" ? { "data-tour": "assistant-approval" } : {},
        title: { sx: { whiteSpace: "normal" } },
      },
    },
  },
};

const partRenderers = {
  "data-reasoning": ReasoningPartRenderer,
  "data-chart": ChartPartRenderer,
  "data-question": QuestionPartRenderer,
  "data-sources": SourcesPartRenderer,
  file: ImagePartRenderer,
};

const MAX_ATTACHMENTS = 4;
const ATTACHMENT_RULES = `Attach CSV files (up to 200 KB) or, with a model that reads images, JPEG, PNG, WebP or GIF images: at most ${MAX_ATTACHMENTS}.`;

/** The limits a choice of files ran into, each once */
const refusedLimits = (rejections) =>
  new Set(rejections.map(({ file, reason }) => (reason === "file-count" ? LIMITS.tooManyFiles : refusedKind(file))));

// The conversation continues by itself after the user's Approve or Deny and
// after the browser tools' outputs were added
const sendAutomaticallyWhen = (options) =>
  lastAssistantMessageIsCompleteWithApprovalResponses(options) ||
  lastAssistantMessageIsCompleteWithToolCalls(options);

// Memory has no SSE events: after a reply that saved, changed or deleted a
// note, the page's loaders run again so Settings > Memory shows it
const MEMORY_TOOLS = ["tool-remember", "tool-update_memory", "tool-forget"];
const changedMemory = (message) =>
  message.parts.some(
    (part) => MEMORY_TOOLS.includes(part.type) && part.state === "output-available",
  );

// Starter prompts, shown by ChatBox while the conversation is empty; a click
// fills the composer, so the user can change it before sending. "Set up my
// budget" comes first, and only while the budget has no envelopes of its own
// (GET /api/assistant's budgetEmpty)
const suggestions = [
  {
    label: "Monthly check-in",
    value:
      "Do my monthly check-in: what changed since last month, which envelopes keep running short, and whether my goals are on or off track.",
  },
  { label: "Where did my money go this month?", value: "Where did my money go this month?" },
  { label: "Which envelopes are overspent?", value: "Which envelopes are overspent right now?" },
];
const setupSuggestions = [
  { label: "Set up my budget", value: "Help me set up my budget from my bank statements." },
  ...suggestions,
];

// How the panel sits on screen, kept current by the panel (there is one)
let screen = { chatCovers: false, pageListView: false };
// Where the user is now, for each request and the read_screen tool
const currentPage = () => pageContext(globalThis.location, screen);

// The whole conversation goes with every request, with the user's local date
// and the page they're on
const transport = new DefaultChatTransport({
  api: apiUrl("assistant/chat"),
  credentials: "include",
  headers: { "x-tab-id": tabId, "x-app-version": packageInfo.version },
  body: () => ({
    today: DateTime.now().toISODate(),
    modelID: storedModelID(),
    page: currentPage(),
  }),
  // An expired session opens the sign-in dialog, like any other API call, and
  // a server that can't be reached says so (not "Failed to fetch", or a
  // proxy's HTML page as the error)
  fetch: async (input, init) => {
    const response = await fetchOrUnreachable(input, init);
    if (response.status === 401) notifySignedOut();
    if (!response.ok) {
      const json = await response.clone().json().catch(() => null);
      if (isUnreachableAnswer(response.status, json)) throw unreachableError();
    }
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

// In the send button's place, so like it (MUI's own style) it pushes itself
// to the right end of the toolbar; otherwise the toolbar spreads its items
// and the attach button moves to the middle
function StopButton({ onStop }) {
  return (
    <IconButton aria-label="Stop" color="primary" onClick={onStop} sx={{ marginInlineStart: "auto" }}>
      <Stop />
    </IconButton>
  );
}

// The composer's button row with the model picker before the send button.
// `typed` is what the assistant's tour types in the composer for the user
function ComposerToolbar({ models, modelID, onModelChange, typed, children, ...props }) {
  const { setValue } = useComposerContext();
  useEffect(() => {
    if (typed) setValue(typed);
  }, [typed, setValue]);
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

// Reports a reply: called with its text
const ReportContext = createContext(null);

const textOf = (message) =>
  message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n\n");

// A finished reply's bubble with its token counts and the flag that reports it
// under it (the grid's free "error" row)
function MessageContentWithFooter(props) {
  const { messageId, message, role, streaming } = useMessageContext();
  const usage = use(UsageContext)[messageId];
  const onReport = use(ReportContext);
  const answer = role === "assistant" && !streaming ? textOf(message) : "";
  return (
    <>
      <ChatMessageContent {...props} />
      {(usage || answer) && (
        <Stack direction="row" sx={{ gridArea: "error", alignItems: "center", gap: 0.5, px: 0.5 }}>
          {usage && (
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              {formatTokens(usage)}
            </Typography>
          )}
          {answer && (
            <Tooltip title="Report this answer">
              <IconButton size="small" aria-label="Report this answer" onClick={() => onReport(answer)}>
                <FlagOutlined sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      )}
    </>
  );
}

// The panel's alerts and the Approve all bar, shown just above the composer
const NoticesContext = createContext(null);

// The thread's root (ChatBox's `conversationRoot` slot): MUI's own styles
// plus the notices after the messages; `order` keeps the composer below them
const threadStyles = {
  display: "flex",
  flexDirection: "column",
  flex: 1,
  minHeight: 0,
  minWidth: 0,
  overflow: "hidden",
  [`& > .${chatComposerClasses.root}`]: { order: 1 },
};
// eslint-disable-next-line no-unused-vars -- MUI's slot state, not a DOM attribute
function ThreadRoot({ children, ownerState, ...props }) {
  return (
    <Box {...props} sx={threadStyles}>
      {children}
      {use(NoticesContext)}
    </Box>
  );
}

export default function AssistantPanel({ open, onClose }) {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down(LIST_VIEW_BREAKPOINT));
  // Whether the page beside the drawer is narrow enough for list view
  const pageListView = usePageMediaQuery("down", LIST_VIEW_BREAKPOINT);
  useEffect(() => {
    screen = { chatCovers: isPhone, pageListView };
  });
  const [drawerWidth, setDrawerWidth] = useState(readAssistantDrawerWidth);
  // Tell the page how much room the drawer takes (usePageMediaQuery)
  useEffect(() => {
    const shown =
      open && !isPhone
        ? Math.min(drawerWidth, (window.innerWidth * MAX_DRAWER_VW) / 100)
        : 0;
    publishAssistantDrawerWidth(Math.floor(shown));
    return () => publishAssistantDrawerWidth(0);
  }, [open, isPhone, drawerWidth]);
  const { setSnackbar } = use(StateContext);
  const [initialID] = useState(storedConversationID);
  const [conversation, setConversation] = useState(() => ({
    id: initialID ?? newConversationID(),
    messages: [],
  }));
  // The latest chat and navigate, for callbacks made once (useChat's
  // onToolCall, the adapter)
  const chatRef = useRef(null);
  const contentRef = useRef(null);
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  const revalidator = useRevalidator();
  const revalidatorRef = useRef(revalidator);
  const { updates } = useRouteLoaderData(routeIds.main) ?? {};
  const closeRef = useRef(onClose);
  const updatesRef = useRef(updates);
  useEffect(() => {
    navigateRef.current = navigate;
    revalidatorRef.current = revalidator;
    closeRef.current = onClose;
    updatesRef.current = updates;
  });
  const chat = useChat({
    id: conversation.id,
    messages: conversation.messages,
    transport,
    sendAutomaticallyWhen,
    onFinish: ({ message }) => {
      if (changedMemory(message)) revalidatorRef.current.revalidate();
    },
    onToolCall: ({ toolCall }) => {
      if (!isBrowserTool(toolCall.toolName)) return;
      const answer = { tool: toolCall.toolName, toolCallId: toolCall.toolCallId };
      // Not awaited: the output is added once the tool has run
      runBrowserTool(toolCall.toolName, toolCall.input, {
        navigate: (path) => navigateRef.current(path),
        currentPage,
        closeChat: () => screen.chatCovers && closeRef.current(),
        updates: updatesRef.current,
        revalidate: () => revalidatorRef.current.revalidate(),
      }).then(
        (output) => chatRef.current.addToolOutput({ ...answer, output }),
        (error) =>
          chatRef.current.addToolOutput({
            ...answer,
            state: "output-error",
            errorText: error.message,
          }),
      );
    },
  });
  const markSeen = useAssistantUndo(chat.messages);
  const [historyAnchor, setHistoryAnchor] = useState(null);

  // The "Ask before changes" setting (kept on the server) and the models
  // (fetched whenever the panel opens: Settings may have changed them)
  const [askFirst, setAskFirst] = useState(true);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [models, setModels] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [budgetEmpty, setBudgetEmpty] = useState(false);
  const [choice, setChoice] = useState(storedModelID);
  // Why the last attachment couldn't be sent (shrinking or uploading failed)
  const [attachError, setAttachError] = useState(null);
  useEffect(() => {
    if (!open) return;
    fetchWrapper({ url: "assistant" })
      .then((assistant) => {
        setAskFirst(assistant.approval !== "allow");
        setModels(assistant.models);
        setBudgetEmpty(assistant.budgetEmpty);
      })
      .catch(() => {}) // the default stays; the chat itself reports problems
      .finally(() => setLoaded(true));
  }, [open]);
  // The remembered model if it still exists, else the first (the default)
  const modelID = models.some((model) => model.id === choice)
    ? choice
    : (models[0]?.id ?? "");
  const vision = models.find((model) => model.id === modelID)?.vision;
  // The services agreed to, and a model picked from one that isn't yet
  const [agreed, setAgreed] = useState(agreedServices);
  const [pickedID, setPickedID] = useState(null);
  const askedService = models.find((model) => model.id === (pickedID ?? modelID))?.service;
  const asksToSend = askedService !== undefined && !agreed.includes(askedService);
  const changeModel = useCallback(
    (newID) => {
      const { service } = models.find((model) => model.id === newID);
      if (!agreed.includes(service)) return setPickedID(newID);
      storeModelID(newID);
      setChoice(newID);
    },
    [models, agreed],
  );
  const agreeToSend = () => {
    setAgreed(agreeToService(askedService));
    if (pickedID) {
      storeModelID(pickedID);
      setChoice(pickedID);
      setPickedID(null);
    }
  };
  // Back to the model there was, or out of the assistant
  const declineToSend = () => (pickedID ? setPickedID(null) : onClose());
  const { openFeedback, feedbackDialog } = useFeedback();
  const usageByMessage = useMemo(
    () =>
      Object.fromEntries(
        chat.messages
          .filter((message) => message.metadata?.usage)
          .map((message) => [
            message.id,
            { ...message.metadata.usage, searches: countSearches(message.parts) },
          ]),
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
  const refuseAttachments = (rejections) => {
    setAttachError(ATTACHMENT_RULES);
    refusedLimits(rejections).forEach(countLimit);
  };
  const isStreaming = chat.status === "submitted" || chat.status === "streaming";

  // The adapter is created once and reads the latest chat through a ref
  useEffect(() => {
    chatRef.current = chat;
  });
  const adapter = useMemo(
    () => ({
      sendMessage: async ({ message, attachments, signal }) => {
        const text = message.parts
          .map((part) => (part.type === "text" ? part.text : ""))
          .join("");
        const onAbort = () => chatRef.current.stop();
        signal.addEventListener("abort", onAbort, { once: true });
        setAttachError(null);
        try {
          // The images go up first; one that fails sends nothing
          let files;
          if (attachments?.length > MAX_ATTACHMENTS) {
            setAttachError(ATTACHMENT_RULES);
            countLimit(LIMITS.tooManyFiles);
            return emptyStream();
          }
          try {
            // Slicing can make several files of one image; too many refuses before any upload
            const ready = await shrinkImages((attachments ?? []).map(({ file }) => file));
            files = await Promise.all(ready.map(uploadAttachment));
          } catch (error) {
            setAttachError(error.message);
            if (error.limit) countLimit(error.limit);
            return emptyStream();
          }
          // A failed request doesn't reject: it sets chat.error, shown below
          await chatRef.current.sendMessage({ text, files });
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

  // The answers tapped on a question's card
  const answerQuestion = (toolCallId, answers) =>
    chat.addToolOutput({ tool: "ask_question", toolCallId, output: { answers } });

  const messages = useMemo(
    () => toMuiMessages(chat.messages, isStreaming),
    [chat.messages, isStreaming],
  );
  const showConversation = (id, saved) => {
    chat.stop();
    setConversation({ id, messages: saved });
  };
  const newChat = () => showConversation(newConversationID(), []);
  const { touring, typed } = useAssistantTour({ open, onStart: newChat });

  const slots = useMemo(
    () => ({
      composerInput: PasteImagesTextArea,
      composerSendButton: isStreaming ? StopButton : ChatComposerSendButton,
      composerToolbar: ComposerToolbar,
      messageContent: MessageContentWithFooter,
      conversationRoot: ThreadRoot,
    }),
    [isStreaming],
  );
  const slotProps = useMemo(
    () => ({
      messageContent,
      composerRoot: { "data-tour": "assistant-composer" },
      composerToolbar: { models, modelID, onModelChange: changeModel, typed },
      // A click on a suggestion fills the composer; then Enter can send it
      suggestions: {
        onClick: () => contentRef.current?.querySelector("textarea")?.focus(),
      },
      ...(isStreaming ? { composerSendButton: { onStop: chat.stop } } : {}),
    }),
    [isStreaming, chat.stop, models, modelID, changeModel, typed],
  );

  // Reopens the conversation of the last visit (once the panel first opens),
  // unless the user has already sent something or started another chat
  useEffect(() => {
    if (!initialID) return;
    let ignore = false;
    fetchWrapper({ url: `assistant/conversations/${encodeURIComponent(initialID)}` })
      .then((saved) => {
        if (ignore || chatRef.current.id !== initialID || chatRef.current.messages.length > 0)
          return;
        markSeen(saved.messages);
        chatRef.current.setMessages(saved.messages);
      })
      .catch(() => {}); // deleted since: the empty chat stays
    return () => {
      ignore = true;
    };
  }, [initialID, markSeen]);

  // A conversation with messages is what a reload reopens (an empty one isn't
  // saved on the server yet, so its ID is forgotten)
  const hasMessages = chat.messages.length > 0;
  useEffect(() => {
    storeConversationID(hasMessages ? conversation.id : undefined);
  }, [conversation.id, hasMessages]);

  const openConversation = async (id) => {
    setHistoryAnchor(null);
    if (id === conversation.id) return;
    try {
      const saved = await fetchWrapper({
        url: `assistant/conversations/${encodeURIComponent(id)}`,
      });
      markSeen(saved.messages);
      showConversation(id, saved.messages);
    } catch (error) {
      setSnackbar({ severity: "error", children: error.message });
    }
  };

  // What the chat is doing, for the assistant's tour (tours.js `chatData`)
  const chatState = () => {
    if (!open) return "closed";
    if (asksToSend) return "notice";
    if (isStreaming) return "replying";
    if (chat.error || attachError) return "failed";
    if (waitingApprovals(chat.messages).length > 0) return "asking";
    return hasMessages ? "answered" : "ready";
  };

  const usageText = totals
    ? formatTokens(totals) +
      (totals.cost !== null ? ` · ${formatCost(totals.cost)}` : "")
    : "";

  const notices = (
    <>
      {!isStreaming && (
        <ApproveAllBar
          approvalIDs={waitingApprovals(chat.messages)}
          onRespond={adapter.addToolApprovalResponse}
        />
      )}
      {(attachError || chat.error) && (
        <Alert
          severity="error"
          onClose={() => (attachError ? setAttachError(null) : chat.clearError())}
        >
          {attachError ?? errorText(chat.error)}
        </Alert>
      )}
    </>
  );
  const chatBox = (
    <AnswerContext value={answerQuestion}>
      <UsageContext value={usageByMessage}>
        <ReportContext value={openFeedback}>
          <NoticesContext value={notices}>
            <ChatBox
              adapter={adapter}
              messages={messages}
              partRenderers={partRenderers}
              slots={slots}
              slotProps={slotProps}
              suggestions={budgetEmpty ? setupSuggestions : suggestions}
              features={{
                attachments: {
                  acceptedMimeTypes: vision ? [...CSV_TYPES, ...IMAGE_TYPES] : CSV_TYPES,
                  maxFileCount: MAX_ATTACHMENTS,
                  onAttachmentReject: refuseAttachments,
                },
                conversationHeader: false,
                suggestions: !hasMessages,
              }}
              sx={{ flexGrow: 1, minHeight: 0, border: 0 }}
            />
          </NoticesContext>
        </ReportContext>
      </UsageContext>
    </AnswerContext>
  );
  const content = (
    <Box
      ref={contentRef}
      data-tour="assistant-chat"
      data-chat={chatState()}
      data-asks-first={askFirst}
      sx={{
        display: "flex",
        flexDirection: "column",
        flexGrow: 1,
        minHeight: 0,
        minWidth: 0,
      }}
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
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography variant="h6" component="h2">
            Assistant
          </Typography>
          {totals && (
            <Tooltip title={usageText}>
              <Typography
                variant="caption"
                noWrap
                aria-label="Conversation usage"
                sx={{ display: "block", color: "text.secondary" }}
              >
                {usageText}
              </Typography>
            </Tooltip>
          )}
        </Box>
        <Tooltip title="New chat">
          <IconButton aria-label="New chat" onClick={newChat}>
            <AddComment />
          </IconButton>
        </Tooltip>
        <IconButton
          aria-label="Conversations"
          aria-haspopup="true"
          onClick={(event) => setHistoryAnchor(event.currentTarget)}
        >
          <History />
        </IconButton>
        <ConversationMenu
          anchorEl={historyAnchor}
          onClose={() => setHistoryAnchor(null)}
          currentID={conversation.id}
          onOpen={openConversation}
          onDeleted={(id) => id === conversation.id && newChat()}
        />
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
      {feedbackDialog}
      {asksToSend ? (
        <SendNotice service={askedService} onAgree={agreeToSend} onDecline={declineToSend} />
      ) : (
        // Nothing for the moment it takes to know who the first question goes to
        (loaded || agreed.length > 0) && chatBox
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
        // Its tour's popover shows over it (TourStyles.jsx) and can take the focus
        className={touring ? "app-tour-chat" : undefined}
        disableEnforceFocus={touring}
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
  // the width in the layout; its paper is fixed, below the top bar (a docked
  // drawer's paper starts there, Theme/MainTheme.js).
  return (
    <Drawer
      variant="persistent"
      anchor="right"
      open={open}
      sx={{
        flexShrink: 0,
        width: open ? `min(${drawerWidth}px, ${MAX_DRAWER_VW}vw)` : 0,
        transition: theme.transitions.create("width", {
          duration: theme.transitions.duration.shortest,
        }),
      }}
      slotProps={{
        paper: {
          role: "complementary",
          "aria-label": "Assistant",
          sx: { width: drawerWidth, maxWidth: `${MAX_DRAWER_VW}vw` },
        },
      }}
    >
      <Box sx={{ display: "flex", flexGrow: 1, minHeight: 0, minWidth: 0 }}>
        <DrawerResizeHandle width={drawerWidth} onResize={setDrawerWidth} />
        {content}
      </Box>
    </Drawer>
  );
}
