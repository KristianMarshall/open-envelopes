import { ListItem, ListItemText, Typography } from "@mui/material";
import { useLoaderData } from "react-router-dom";
import { currencyFormatter, getCurrencyColour } from "../../utils/common";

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
              <ListItemText
                primary={balanceFormatted}
                primaryTypographyProps={{
                  color: getCurrencyColour(category.Balance),
                  fontWeight: category.catGroupID === 1 && "fontWeightBold",
                }}
              />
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
      })}
    </>
  );
}
