import { ListItem, ListItemText, Typography } from "@mui/material";
import { useLoaderData } from "react-router";
import { formatMoney, getCurrencyColour } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { Box } from "@mui/system";
import LowBalanceWarning from "../LowBalanceWarning";

export default function CategoryBalance() {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const { categoryBalances } = useLoaderData();
  return (
    <>
      <ListItem>
        <Typography variant="h5">Envelopes</Typography>
      </ListItem>
      {categoryBalances.map((category) => {
        const balanceFormatted = formatMoney(category.Balance);
        return (
          <ListItem
            key={category.categoryID}
            secondaryAction={
              <Box sx={{ display: "flex", alignItems: "center" }}>
                {category.Balance < 0 && <LowBalanceWarning size="small" />}
                <ListItemText
                  primary={balanceFormatted}
                  slotProps={{
                    primary: {
                      sx: {
                        color: getCurrencyColour(category.Balance),
                        fontWeight:
                          category.catGroupID === 1 ? "fontWeightBold" : undefined,
                      },
                    },
                  }}
                />
              </Box>
            }
          >
            <ListItemText
              slotProps={{
                primary: {
                  sx: {
                    fontWeight:
                      category.catGroupID === 1 ? "fontWeightBold" : undefined,
                  },
                },
              }}
            >
              {category.categoryName}
            </ListItemText>
          </ListItem>
        );
      })}
    </>
  );
}
