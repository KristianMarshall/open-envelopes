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
            key={category.categoryId}
            secondaryAction={
              <ListItemText
                primary={balanceFormatted}
                primaryTypographyProps={{
                  color: getCurrencyColour(category.Balance),
                }}
              />
            }
          >
            <ListItemText primary={category.Envelope} />
          </ListItem>
        );
      })}
    </>
  );
}
