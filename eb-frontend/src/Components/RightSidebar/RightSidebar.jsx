import { List, useMediaQuery, useTheme } from "@mui/material";
import AccountBalance from "./AccountBalance";
import CategoryBalance from "./CategoryBalance";
import { useLocation } from "react-router-dom";

export default function RightSidebar({ isOpen, setIsOpen }) {
  let location = useLocation();
  const theme = useTheme();
  const isSmaller = useMediaQuery(theme.breakpoints.down("md"));
  return (
    <List dense>
      <AccountBalance
        isOpen={isOpen}
        setIsOpen={setIsOpen}
        isSmaller={isSmaller}
      />

      {location.pathname !== "/" && !isSmaller && (
        <CategoryBalance isOpen={isOpen} />
      )}
    </List>
  );
}
