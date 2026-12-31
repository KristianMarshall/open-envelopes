import { useNavigate, Link } from "react-router";
import { Box, List, ListItemButton, Typography } from "@mui/material";
import { ChevronRight } from "@mui/icons-material";
import { PieChart } from "#mui-x/charts";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney, formatMoneyNoCents } from "../../utils/common";
import { OTHER_COLOUR } from "./spendingColours";
import { spendingSlices } from "./spendingReport";

const DONUT_SIZE = 220;

const percent = (share) =>
  share > 0 && share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`;

/** "of $450.00 budget", "$20.00 over $450.00 budget" or "no budget" */
function budgetText({ total, budget }) {
  if (!(budget > 0)) return "No budget";
  return total > budget
    ? `${formatMoney(total - budget)} over ${formatMoney(budget)} budget`
    : `of ${formatMoney(budget)} budget`;
}

/**
 * The donut of `lines` (`spendingLines`) with what was spent in the middle,
 * and the list of them. A slice or a line opens what is in it: `addressOf`
 * gives the address of a line's `item`.
 */
export default function WhereItWent({ lines, when, addressOf }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const navigate = useNavigate();
  const slices = spendingSlices(lines, OTHER_COLOUR);
  const total = lines.reduce((sum, line) => sum + line.total, 0);

  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
      }}
    >
      {slices.length === 0 ? (
        <Typography sx={{ color: "text.secondary", py: 2 }}>
          Nothing spent {when}
        </Typography>
      ) : (
        <Box sx={{ position: "relative", width: DONUT_SIZE, height: DONUT_SIZE }}>
          <PieChart
            width={DONUT_SIZE}
            height={DONUT_SIZE}
            hideLegend
            margin={0}
            sx={{ "& .MuiPieChart-arc": { cursor: "pointer" } }}
            onItemClick={(_event, { dataIndex }) => {
              const { item } = slices[dataIndex];
              if (item) navigate(addressOf(item), { preventScrollReset: true });
            }}
            series={[
              {
                data: slices,
                innerRadius: "62%",
                paddingAngle: slices.length > 1 ? 1.5 : 0,
                cornerRadius: 3,
                highlightScope: { fade: "global", highlight: "item" },
                valueFormatter: (slice) => formatMoney(slice.value),
              },
            ]}
          />
          <Box
            sx={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Spent
            </Typography>
            <Typography sx={{ fontWeight: "bold" }}>
              {formatMoneyNoCents(Math.round(total))}
            </Typography>
          </Box>
        </Box>
      )}
      <List dense disablePadding sx={{ flex: "1 1 260px", minWidth: 0 }}>
        {lines.map((line) => (
          <li key={addressOf(line.item)}>
            <ListItemButton
              component={Link}
              nativeButton={false}
              to={addressOf(line.item)}
              preventScrollReset
              sx={{ gap: 1, px: 0.5, borderRadius: 1 }}
            >
              <Box
                sx={{
                  width: 12,
                  height: 12,
                  borderRadius: "50%",
                  bgcolor: line.colour,
                  flexShrink: 0,
                }}
              />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box sx={{ display: "flex", gap: 1 }}>
                  <Typography noWrap sx={{ flex: 1, minWidth: 0 }}>
                    {line.name}
                  </Typography>
                  <Typography>{formatMoney(line.total)}</Typography>
                </Box>
                <Box
                  sx={{ display: "flex", gap: 1, color: "text.secondary" }}
                >
                  <Typography
                    variant="body2"
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      color:
                        line.budget > 0 && line.total > line.budget
                          ? "error.light"
                          : undefined,
                    }}
                  >
                    {line.item.vendorID === undefined && budgetText(line)}
                  </Typography>
                  <Typography variant="body2">{percent(line.share)}</Typography>
                </Box>
              </Box>
              <ChevronRight fontSize="small" color="action" />
            </ListItemButton>
          </li>
        ))}
      </List>
    </Box>
  );
}
