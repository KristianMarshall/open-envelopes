import { ListItem, ListItemText, Typography } from "@mui/material";
import { useLoaderData } from "react-router";
import { currencyFormatter, getCurrencyColour } from "../../utils/common";
import { Box } from "@mui/system";
import LowBalanceWarning from "../LowBalanceWarning";

export default function CategoryBalance() {
  const { categoryBalances } = useLoaderData();
  return (
    <>
      <ListItem>
        <Typography variant="h5">Envelopes</Typography>
      </ListItem>
      {categoryBalances.map((category) => {
        const balanceFormatted = currencyFormatter.format(category.Balance);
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
