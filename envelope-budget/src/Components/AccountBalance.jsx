import {
  IconButton,
  List,
  ListItem,
  ListItemText,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useLoaderData } from "react-router-dom";
import { currencyFormatter } from "../utils/common";
import { ExpandLess } from "@mui/icons-material";

export default function AccountBalance({ isOpen, setIsOpen }) {
  const { accounts } = useLoaderData();
  const theme = useTheme();
  const isSmaller = useMediaQuery(theme.breakpoints.down("md"));

  return (
    <>
      <List dense>
        <ListItem
          disableGutters
          secondaryAction={
            <IconButton
              sx={{ transform: !isSmaller && !isOpen && "translateX(-20px)" }}
              onClick={() => setIsOpen(!isOpen)}
            >
              <ExpandLess
                sx={{
                  transform: isOpen
                    ? isSmaller
                      ? "rotate(0deg)"
                      : "rotate(270deg)"
                    : isSmaller
                    ? "rotate(180deg)"
                    : "rotate(90deg)",
                  transition: "transform 0.25s",
                  right: !isOpen && "0.5rem",
                }}
              />
            </IconButton>
          }
        >
          <Typography
            sx={{ visibility: !isOpen && !isSmaller && "hidden" }}
            variant="h6"
          >
            Accounts
          </Typography>
        </ListItem>
        {isOpen &&
          accounts.map((account) => {
            const balance = currencyFormatter.format(account.balance);
            return (
              <ListItem
                key={account.accountID}
                disableGutters
                secondaryAction={
                  <ListItemText
                    primary={balance}
                    primaryTypographyProps={{
                      color:
                        account.balance > 0
                          ? "success.light"
                          : account.balance < 0 && "error.light",
                    }}
                  />
                }
              >
                <ListItemText primary={account.accountName} />
              </ListItem>
            );
          })}
      </List>
    </>
  );
}
