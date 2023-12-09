import {
  IconButton,
  List,
  ListItem,
  ListItemText,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { useLoaderData } from "react-router-dom";
import { currencyFormatter } from "../utils/common";
import {
  ExpandLess,
  WatchLater,
  WatchLaterOutlined,
} from "@mui/icons-material";
import { useState } from "react";

export default function AccountBalance({ isOpen, setIsOpen }) {
  const { accounts } = useLoaderData();
  const [viewPending, setViewPending] = useState(false);
  const theme = useTheme();
  const isSmaller = useMediaQuery(theme.breakpoints.down("md"));

  return (
    <>
      <List dense>
        <ListItem
          disableGutters
          secondaryAction={
            <IconButton
              sx={{ transform: !isSmaller && !isOpen && "translateX(-10px)" }}
              onClick={() => setIsOpen(!isOpen)}
            >
              <Tooltip title="Toggle Accounts" placement="top">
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
              </Tooltip>
            </IconButton>
          }
        >
          <Typography
            sx={{ visibility: !isOpen && !isSmaller && "hidden" }}
            variant="h6"
          >
            Accounts
          </Typography>
          <Tooltip title="Pending" placement="top">
            <IconButton
              sx={{ display: !isOpen && !isSmaller && "none" }}
              size="small"
              onClick={() => setViewPending(!viewPending)}
            >
              {viewPending ? <WatchLater /> : <WatchLaterOutlined />}
            </IconButton>
          </Tooltip>
        </ListItem>
        {isOpen &&
          accounts.map((account) => {
            const balance = viewPending
              ? account.pendingBalance
              : account.balance;
            const balanceFormatted = currencyFormatter.format(balance);
            return (
              <ListItem
                key={account.accountID}
                disableGutters
                secondaryAction={
                  <ListItemText
                    primary={balanceFormatted}
                    primaryTypographyProps={{
                      color:
                        balance > 0
                          ? "success.light"
                          : balance < 0 && "error.light",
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
