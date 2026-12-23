// The line under the Transactions toolbar about the rows held at the table's
// top (useTopRows.js), in their order: how many were just added, and how many are
// pending, which a tap shows or folds away. Nothing when there are none.
import {
  ChevronLeft,
  ChevronRight,
  ExpandLess,
  ExpandMore,
} from "@mui/icons-material";
import { Box, Button, IconButton, Typography } from "@mui/material";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney } from "../../utils/common";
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

export default function TopRowsStrip({
  lines: { added, pending },
  onTogglePending,
  onPendingPage,
  onFinishAdded,
  onAddedPage,
}) {
  // Re-renders when privacy mode flips: it shows an amount
  usePrivacyMode();
  if (!added && !pending) return null;
  const isOverdue = pending?.oldestDays > OVERDUE_DAYS;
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
        <Box sx={SECTION}>
          <Button
            size="small"
            color={isOverdue ? "warning" : "inherit"}
            variant={isOverdue ? "outlined" : "text"}
            aria-expanded={pending.isOpen}
            startIcon={pending.isOpen ? <ExpandLess /> : <ExpandMore />}
            onClick={onTogglePending}
            sx={{ textTransform: "none", textAlign: "left" }}
          >
            {pending.count} pending · {formatMoney(pending.total)} ·{" "}
            {ageText(pending.oldestDays)}
          </Button>
          {pending.isOpen && (
            <Pager line={pending} name="pending" onPage={onPendingPage} />
          )}
        </Box>
      )}
    </Box>
  );
}
