// The first-load placeholder for the Portfolio page.
import { Box, Skeleton, Stack } from "@mui/material";

export default function PortfolioLoading() {
  return (
    <Stack aria-label="Loading portfolio" spacing={2} sx={{ maxWidth: 1500 }}>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4, 1fr)" }, gap: 2 }}>
        {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} variant="rounded" height={64} />)}
      </Box>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "2fr 1fr" }, gap: 2 }}>
        <Skeleton variant="rounded" height={300} />
        <Skeleton variant="rounded" height={300} />
      </Box>
      <Skeleton variant="rounded" height={360} />
    </Stack>
  );
}
