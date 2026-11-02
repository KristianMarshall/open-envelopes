import { MenuItem, Stack, TextField, Typography } from "@mui/material";
import { use } from "react";
import { StateContext } from "../../Context";
import { DENSITIES } from "../../Hooks/useGridDensity";

export function DisplaySettings() {
  const { density, setDensity } = use(StateContext);

  return (
    <Stack spacing={2} sx={{ maxWidth: "30rem" }}>
      <Typography variant="h5" component="h2">
        Display
      </Typography>
      <TextField
        select
        label="Row density"
        value={density}
        onChange={(event) => setDensity(event.target.value)}
        helperText="The height of the rows in every table. Saved on this device only."
      >
        {DENSITIES.map(({ value, label }) => (
          <MenuItem key={value} value={value}>
            {label}
          </MenuItem>
        ))}
      </TextField>
    </Stack>
  );
}
