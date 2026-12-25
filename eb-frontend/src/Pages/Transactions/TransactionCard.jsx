import { use } from "react";
import { Check, CheckCircleOutlined, Close } from "@mui/icons-material";
import { Box, Chip, IconButton, Typography } from "@mui/material";
import { useLoaderData } from "react-router";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import { formatMoney, getCurrencyColour } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { RowActionsContext } from "./rowActions";
import { transactionCardText } from "./transactionCardText";

function CardButton({ label, Icon, onClick }) {
  return (
    <IconButton
      aria-label={label}
      // A finger's size without making the card taller
      sx={{ my: -1.5, mr: -1 }}
      onClick={(event) => {
        // Not a tap on the card, which opens it
        event.stopPropagation();
        onClick();
      }}
    >
      <Icon />
    </IconButton>
  );
}

/**
 * A transaction in the grid's list view (phones): its title and the amount,
 * then its details (see transactionCardText). A pending one gets a
 * chip and a button that marks it cleared; the grid itself tints its row. A
 * suggested one says why it is there, with buttons to add it or leave it out.
 */
export function TransactionCard({ row }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const actions = use(RowActionsContext);
  const maps = useLoaderData();
  const { title, details } = transactionCardText(row, maps);

  return (
    <Box
      sx={{
        width: "100%",
        // Fill the row, so the two lines sit in its middle (the cell would
        // leave them at its top)
        height: "100%",
        minWidth: 0,
        px: LIST_VIEW_CARD_PADDING,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 0.5,
      }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography noWrap sx={{ fontWeight: "bold", minWidth: 0 }}>
          {title}
        </Typography>
        <Typography
          sx={{
            fontWeight: "bold",
            flexShrink: 0,
            color: getCurrencyColour(row.transactionAmt),
          }}
        >
          {formatMoney(row.transactionAmt)}
        </Typography>
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Typography
          variant="body2"
          noWrap
          sx={{ color: "text.secondary", minWidth: 0, flexGrow: 1 }}
        >
          {details}
        </Typography>
        {row.transactionPending === 1 && (
          <>
            <Chip
              label="Pending"
              size="small"
              color="warning"
              variant="outlined"
            />
            <CardButton
              label="Mark cleared"
              Icon={CheckCircleOutlined}
              onClick={() => actions.clearPending(row)}
            />
          </>
        )}
        {row.suggestion && (
          <>
            <Chip label={`✨ ${row.suggestion.reason}`} size="small" />
            <CardButton
              label="Not this one"
              Icon={Close}
              onClick={() => actions.refuseSuggestion(row)}
            />
            <CardButton
              label="Add it"
              Icon={Check}
              onClick={() => actions.acceptSuggestion(row)}
            />
          </>
        )}
      </Box>
    </Box>
  );
}
