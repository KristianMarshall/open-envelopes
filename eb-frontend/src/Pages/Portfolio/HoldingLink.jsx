// A link that opens a holding's view on the Portfolio page (`?holding=`),
// keeping the account shown.
import { Link as RouterLink, useSearchParams } from "react-router";
import { Link } from "@mui/material";
import { holdingSearch } from "./portfolioData";

export default function HoldingLink({ securityID, children, sx }) {
  const [params] = useSearchParams();
  return (
    <Link
      component={RouterLink}
      to={holdingSearch(params, securityID)}
      underline="hover"
      color="inherit"
      sx={sx}
    >
      {children}
    </Link>
  );
}
