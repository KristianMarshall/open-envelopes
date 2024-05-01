import { ListItem, ListItemText, Skeleton, Typography } from "@mui/material";
import { currencyFormatter, getCurrencyColour } from "../../utils/common";
import { Box } from "@mui/system";
import LowBalanceWarning from "../LowBalanceWarning";
import useProvidedState from "../../Hooks/useProvidedState";

export default function CategoryBalance() {
  const {
    rightSidebar: { categoryBalances },
  } = useProvidedState();

  return (
    <>
      <ListItem>
        <Typography variant="h5">Envelopes</Typography>
      </ListItem>
      {categoryBalances?.map((category) => {
        const balanceFormatted = currencyFormatter.format(category.Balance);
        return (
          <ListItem
            key={category.categoryID}
            secondaryAction={
              <Box display="flex" alignItems="center">
                {category.Balance < 0 && <LowBalanceWarning size="small" />}
                <ListItemText
                  primary={balanceFormatted}
                  primaryTypographyProps={{
                    color: getCurrencyColour(category.Balance),
                    fontWeight: category.catGroupID === 1 && "fontWeightBold",
                  }}
                />
              </Box>
            }
          >
            <ListItemText
              primaryTypographyProps={{
                fontWeight: category.catGroupID === 1 && "fontWeightBold",
              }}
            >
              {category.categoryName}
            </ListItemText>
          </ListItem>
        );
      }) ||
        Array(5)
          .fill()
          .map((_, index) => (
            <ListItem key={index}>
              <ListItemText primary={<Skeleton variant="text" />} />
            </ListItem>
          ))}
    </>
  );
}
