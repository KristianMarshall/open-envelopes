import { Box, Typography } from "@mui/material";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney, getCurrencyColour } from "../../utils/common";
import { sumOfLast } from "./spendingReport";

function Figure({ label, value, note, colour }) {
  return (
    <Box role="group" aria-label={label} sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {label}
      </Typography>
      <Typography
        variant="h6"
        component="p"
        sx={{
          color: colour,
          fontWeight: "bold",
          // Three figures share one row on a phone
          fontSize: { xs: "0.95rem", sm: "1.25rem" },
          whiteSpace: "nowrap",
        }}
      >
        {formatMoney(value)}
      </Typography>
      {note && (
        <Typography variant="caption" sx={{ color: "text.secondary" }}>
          {note}
        </Typography>
      )}
    </Box>
  );
}

/**
 * The figures over the last few `months`: came in, spent and kept, or for the
 * `selected` group, envelope or vendor what was spent, a month's average and
 * what is left of its budget
 */
export default function SpendingFigures({ report, selected, months }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const income = sumOfLast(report.income, months);
  const spent = sumOfLast((selected ?? report).spent, months);
  const kept = income - spent;
  const left = selected ? selected.budget * months - spent : 0;

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "repeat(3, 1fr)", sm: "repeat(3, max-content)" },
        columnGap: { xs: 1, sm: 5 },
      }}
    >
      {!selected && <Figure label="Came in" value={income} />}
      <Figure label="Spent" value={spent} />
      {!selected && (
        <Figure
          label={kept < 0 ? "Short by" : "Kept"}
          value={Math.abs(kept)}
          colour={getCurrencyColour(kept)}
          note={
            income > 0 && kept > 0
              ? `${Math.round((kept / income) * 100)}% of what came in`
              : undefined
          }
        />
      )}
      {selected && months > 1 && (
        <Figure label="A month" value={spent / months} note="on average" />
      )}
      {selected?.budget > 0 && (
        <Figure
          label={left < 0 ? "Over budget" : "Under budget"}
          value={Math.abs(left)}
          colour={getCurrencyColour(left)}
          note={`Budget ${formatMoney(selected.budget * months)}`}
        />
      )}
    </Box>
  );
}
