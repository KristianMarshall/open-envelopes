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
              sx={{
                transform: !isSmaller && !isOpen && "translateY(1px)",
              }}
              onClick={() => setIsOpen(!isOpen)}
            >
              <Tooltip title="Toggle Accounts" placement="top">
                <ExpandLess
                  sx={{
                    transform: isOpen
                      ? isSmaller
                        ? "scale(1,1)"
                        : "rotate(90deg) scale(1,1)"
                      : isSmaller
                      ? "scale(1,-1)"
                      : "rotate(90deg) scale(1,-1)",
                    transition: "transform 0.4s",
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
