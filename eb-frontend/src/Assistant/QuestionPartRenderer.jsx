// The assistant's question in the chat (the ask_question tool): a card with
// the question and its answers to tap. One tap answers it; when several can be
// picked they are checkboxes with a Send button. The composer below takes any
// other answer. Afterwards the card is the question with what was picked, or
// the question alone when the user typed instead. Of several asked at once,
// one shows at a time ("1 of 3"). toMuiMessages makes the
// call a `data-question` part and AssistantPanel passes this as that part's
// renderer, and what an answer does through AnswerContext.
import { Check, CheckBox, CheckBoxOutlineBlank } from "@mui/icons-material";
import { Box, Button, Chip, Stack, Typography } from "@mui/material";
import { use, useEffect, useId, useRef, useState } from "react";
import { AnswerContext } from "./answerContext";

function OptionButton({ option, checked, onClick }) {
  const isCheckbox = checked !== undefined;
  return (
    <Button
      variant="outlined"
      onClick={onClick}
      {...(isCheckbox && {
        role: "checkbox",
        "aria-checked": checked,
        startIcon: checked ? <CheckBox /> : <CheckBoxOutlineBlank />,
      })}
      sx={{ justifyContent: "flex-start", textAlign: "left", textTransform: "none", py: 1 }}
    >
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        {/* The chip goes under a label that leaves it no room */}
        <Stack
          direction="row"
          sx={{ flexWrap: "wrap", alignItems: "center", columnGap: 1, rowGap: 0.5, mb: 0.5 }}
        >
          <Typography variant="body2" sx={{ fontWeight: "fontWeightMedium" }}>
            {option.label}
          </Typography>
          {option.recommended && <Chip label="Recommended" size="small" color="primary" />}
        </Stack>
        {option.detail && (
          <Typography variant="caption" sx={{ display: "block", color: "text.secondary" }}>
            {option.detail}
          </Typography>
        )}
      </Box>
    </Button>
  );
}

export default function QuestionPartRenderer({ part }) {
  const { toolCallId, question, options, multiple, number, count, waiting, answers } = part.data;
  const onAnswer = use(AnswerContext);
  const questionId = useId();
  const [picked, setPicked] = useState([]);
  // The chat doesn't always scroll down to a new card, and this one is waiting
  const cardRef = useRef(null);
  useEffect(() => {
    if (waiting) cardRef.current.scrollIntoView({ block: "nearest" });
  }, [waiting]);
  const toggle = (label) =>
    setPicked((labels) =>
      labels.includes(label) ? labels.filter((one) => one !== label) : [...labels, label],
    );

  return (
    <Stack
      ref={cardRef}
      role="group"
      aria-labelledby={questionId}
      sx={{
        gap: 1,
        my: 0.5,
        p: 1.5,
        border: 1,
        borderColor: waiting ? "primary.main" : "divider",
        borderRadius: 1,
        bgcolor: "background.paper",
      }}
    >
      {waiting && count > 1 && (
        <Typography variant="caption" sx={{ color: "text.secondary" }}>
          {number} of {count}
        </Typography>
      )}
      <Typography
        id={questionId}
        variant="subtitle2"
        sx={{ color: waiting ? "text.primary" : "text.secondary" }}
      >
        {question}
      </Typography>
      {waiting &&
        options.map((option) => (
          <OptionButton
            key={option.label}
            option={option}
            checked={multiple ? picked.includes(option.label) : undefined}
            onClick={() =>
              multiple ? toggle(option.label) : onAnswer(toolCallId, [option.label])
            }
          />
        ))}
      {waiting && multiple && (
        <Button
          variant="contained"
          disabled={picked.length === 0}
          onClick={() =>
            // In the card's order, not the order of the taps
            onAnswer(
              toolCallId,
              options.map(({ label }) => label).filter((label) => picked.includes(label)),
            )
          }
        >
          Send
        </Button>
      )}
      {waiting && (
        <Typography variant="caption" sx={{ color: "text.secondary" }}>
          Or type your own answer below.
        </Typography>
      )}
      {answers.map((answer) => (
        <Stack key={answer} direction="row" sx={{ gap: 1, alignItems: "center" }}>
          <Check color="primary" fontSize="small" />
          <Typography variant="body2">{answer}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}
