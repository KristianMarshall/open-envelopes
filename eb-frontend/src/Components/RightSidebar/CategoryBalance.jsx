import { ListItem, ListItemText, Typography } from "@mui/material";
import { Await, useLoaderData } from "react-router-dom";
import { currencyFormatter, getCurrencyColour } from "../../utils/common";
import { Box } from "@mui/system";
import LowBalanceWarning from "../LowBalanceWarning";
import { Suspense } from "react";

export default function CategoryBalance() {
  const { categoryBalances } = useLoaderData();

  return (
    <>
      <ListItem>
        <Typography variant="h5">Envelopes</Typography>
      </ListItem>
      <Suspense fallback={<ListItem>Loading...</ListItem>}>
        <Await resolve={categoryBalances}>
          {(categoryBalances) => (
            <>
              {categoryBalances.map((category) => {
                const balanceFormatted = currencyFormatter.format(
                  category.Balance
                );
                return (
                  <ListItem
                    key={category.categoryID}
                    secondaryAction={
                      <Box display="flex" alignItems="center">
                        {category.Balance < 0 && (
                          <LowBalanceWarning size="small" />
                        )}
                        <ListItemText
                          primary={balanceFormatted}
                          primaryTypographyProps={{
                            color: getCurrencyColour(category.Balance),
                            fontWeight:
                              category.catGroupID === 1 && "fontWeightBold",
                          }}
                        />
                      </Box>
                    }
                  >
                    <ListItemText
                      primaryTypographyProps={{
                        fontWeight:
                          category.catGroupID === 1 && "fontWeightBold",
                      }}
                    >
                      {category.categoryName}
                    </ListItemText>
                  </ListItem>
                );
              })}
            </>
          )}
        </Await>
      </Suspense>
    </>
  );
}
