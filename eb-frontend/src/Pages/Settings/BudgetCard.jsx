import { Box, Typography } from "@mui/material";
import { useLoaderData } from "react-router";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import { budgetCardText } from "./budgetCardText";
import { usePrivacyMode } from "../../Privacy/privacyMode";

/**
 * A Budget Config row in the grid's list view (phones). A group's header row
 * is a slim heading; an envelope shows its name and monthly budget, then its
 * group, frequency and whether it is hidden (see budgetCardText). The lookups
 * come from the loader.
 */
export function BudgetCard({ row }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const { categoryGroups = [], timeOptions = [] } = useLoaderData();

  if (row.header)
    return (
      <Box
        sx={{
          width: "100%",
          height: "100%",
          px: LIST_VIEW_CARD_PADDING,
          display: "flex",
          alignItems: "center",
        }}
      >
        <Typography variant="body2" noWrap sx={{ fontWeight: "bold" }}>
          {row.categoryName}
        </Typography>
      </Box>
    );

  const { title, amount, details } = budgetCardText(row, {
    groupNames: new Map(
      categoryGroups.map((group) => [group.catGroupID, group.catGroupName]),
    ),
    timeOptions: new Map(
      timeOptions.map((option) => [option.timeOpID, option]),
    ),
    monthlyTimeOpID: timeOptions.find((option) => option.timeOpLength === 12)
      ?.timeOpID,
  });
  return (
    <Box
      // The getting-started tour points at the first card (tours.js)
      data-tour="card"
      sx={{
        width: "100%",
        height: "100%",
        minWidth: 0,
        px: LIST_VIEW_CARD_PADDING,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 0.25,
      }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography noWrap sx={{ fontWeight: "bold", minWidth: 0 }}>
          {title}
        </Typography>
        <Typography sx={{ fontWeight: "bold", flexShrink: 0 }}>
          {amount}
        </Typography>
      </Box>
      <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
        {details}
      </Typography>
    </Box>
  );
}
