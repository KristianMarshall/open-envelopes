// Settings > Display and updates: the way back into the sample budget after its
// Leave (docs/code/sample-budget.md). In the sample itself the top bar's Leave
// is the way out, so there is nothing to show.
import { Button, Stack, Typography } from "@mui/material";
import { use } from "react";
import { StateContext } from "../../Context";
import { isSampleBudget, startSampleBudget } from "../../SampleBudget/sampleMode";

export default function SampleBudgetSection() {
  const { assistantEnabled } = use(StateContext);
  if (isSampleBudget) return null;
  return (
    <Stack
      spacing={1}
      component="section"
      aria-labelledby="sample-budget-section"
      sx={{ alignItems: "flex-start" }}
    >
      <Typography id="sample-budget-section" variant="h6" component="h3">
        Sample budget
      </Typography>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        A made-up household&apos;s budget to look around and try things in. Your
        own budget stays as it is.
      </Typography>
      <Button
        variant="outlined"
        onClick={() => startSampleBudget("/", assistantEnabled)}
      >
        Open the sample budget
      </Button>
    </Stack>
  );
}
