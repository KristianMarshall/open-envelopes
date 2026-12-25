// The line under the Transactions toolbar about the rows held at the table's
// top (useTopRows.js), in their order: how many were just added, how many are
// pending, and how many are upcoming (pending, dated after today). A tap shows
// or folds away the last two. Nothing when there are none.
import {
  ChevronLeft,
  ChevronRight,
  ExpandLess,
  ExpandMore,
} from "@mui/icons-material";
import { Box, Button, IconButton, Typography } from "@mui/material";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney, shortDate } from "../../utils/common";
import { OVERDUE_DAYS } from "./topRows";

const ageText = (days) => {
  if (days === 0) return "from today";
  return `oldest ${days} day${days === 1 ? "" : "s"}`;
};

function Pager({ line, name, onPage }) {
  if (line.lastPage === 0) return null;
  return (
    <>
      <IconButton
        size="small"
        aria-label={`Previous ${name}`}
        disabled={line.page === 0}
        onClick={() => onPage(line.page - 1)}
      >
        <ChevronLeft fontSize="small" />
      </IconButton>
      <Typography variant="body2" noWrap>
        {line.from}–{line.to} of {line.count}
      </Typography>
      <IconButton
        size="small"
        aria-label={`Next ${name}`}
        disabled={line.page === line.lastPage}
        onClick={() => onPage(line.page + 1)}
      >
        <ChevronRight fontSize="small" />
      </IconButton>
    </>
  );
}

const SECTION = { display: "flex", alignItems: "center", minWidth: 0 };

// A line that a tap opens and folds, with the arrows to its other rows
function OpenableLine({ line, name, detail, isWarning, onToggle, onPage }) {
  return (
    <Box sx={SECTION}>
      <Button
        size="small"
        color={isWarning ? "warning" : "inherit"}
        variant={isWarning ? "outlined" : "text"}
        aria-expanded={line.isOpen}
        startIcon={line.isOpen ? <ExpandLess /> : <ExpandMore />}
        onClick={() => onToggle(name)}
        sx={{ textTransform: "none", textAlign: "left" }}
      >
        {line.count} {name} · {formatMoney(line.total)} · {detail}
      </Button>
      {line.isOpen && <Pager line={line} name={name} onPage={onPage} />}
    </Box>
  );
}

export default function TopRowsStrip({
  lines: { added, pending, upcoming },
  onToggleLine,
  onLinePage,
  onFinishAdded,
  onAddedPage,
}) {
  // Re-renders when privacy mode flips: it shows an amount
  usePrivacyMode();
  if (!added && !pending && !upcoming) return null;
  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: 2,
        px: 1,
        py: 0.5,
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      {added && (
        <Box sx={SECTION}>
          <Typography variant="body2" noWrap sx={{ px: 0.5 }}>
            Just added · {added.count}
          </Typography>
          <Pager line={added} name="just added" onPage={onAddedPage} />
          <Button
            size="small"
            aria-label="Done with just added"
            onClick={onFinishAdded}
            sx={{ textTransform: "none" }}
          >
            Done
          </Button>
        </Box>
      )}
      {pending && (
        <OpenableLine
          line={pending}
          name="pending"
          detail={ageText(pending.oldestDays)}
          isWarning={pending.oldestDays > OVERDUE_DAYS}
          onToggle={onToggleLine}
          onPage={onLinePage}
        />
      )}
      {upcoming && (
        <OpenableLine
          line={upcoming}
          name="upcoming"
          detail={`next ${shortDate(upcoming.nextDate)}`}
          onToggle={onToggleLine}
          onPage={onLinePage}
        />
      )}
    </Box>
  );
}
