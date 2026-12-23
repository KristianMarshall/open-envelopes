import { Autocomplete, TextField, Typography } from "@mui/material";
import { useRouteLoaderData } from "react-router";
import useStableOption from "../Hooks/useStableOption";
import { usePrivacyMode } from "../Privacy/privacyMode";
import { getCurrencyColour, leftText } from "../utils/common";
import { GroupHeader, GroupItems } from "./CustomEditCells/AutocompleteGroups";

/**
 * An edit dialog's envelope picker: the envelopes under their groups, each
 * with what it has left, and the picked one's below the field.
 *
 * @param {object[]} options - The envelopes to pick from
 * @param {object} categoryGroupMap - Groups by ID, for the headings
 * @param {number|null} value - The picked envelope's `categoryID`
 * @param {(categoryID: number) => void} onChange
 * @param {string|false|null} [error] - Shown instead of what is left
 * @param {string|false|null} [note] - Added after what is left
 */
export default function EnvelopeField({
  label = "Envelope",
  options,
  categoryGroupMap,
  value,
  onChange,
  error,
  note,
}) {
  // Re-renders when privacy mode flips: it shows balances
  usePrivacyMode();
  const { categoryBalances } = useRouteLoaderData("sidebar");
  const balanceOf = (id) =>
    categoryBalances.find((balance) => balance.categoryID === id)?.Balance;
  const selected = useStableOption(
    options.find((option) => option.categoryID === value),
    "categoryID",
    "categoryName",
  );
  const balance = value ? balanceOf(value) : undefined;
  const hint = [balance !== undefined && leftText(balance), note]
    .filter(Boolean)
    .join(" · ");

  return (
    <Autocomplete
      autoHighlight
      disableClearable
      openOnFocus
      value={selected}
      onChange={(_event, option) => onChange(option.categoryID)}
      options={options}
      isOptionEqualToValue={(option, current) =>
        option.categoryID === current?.categoryID
      }
      groupBy={(option) => option.catGroupID}
      getOptionLabel={(option) => option.categoryName}
      getOptionKey={(option) => option.categoryID}
      renderGroup={(params) => (
        <li key={params.key}>
          <GroupHeader>
            {categoryGroupMap[params.group]?.catGroupName}
          </GroupHeader>
          <GroupItems>{params.children}</GroupItems>
        </li>
      )}
      renderOption={(props, option) => {
        const { key, ...optionProps } = props;
        const left = balanceOf(option.categoryID);
        return (
          <li key={key} {...optionProps}>
            <Typography noWrap sx={{ flexGrow: 1, minWidth: 0 }}>
              {option.categoryName}
            </Typography>
            {left !== undefined && (
              <Typography
                variant="body2"
                sx={{ flexShrink: 0, ml: 1, color: getCurrencyColour(left) }}
              >
                {leftText(left)}
              </Typography>
            )}
          </li>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          error={Boolean(error)}
          helperText={error || hint || undefined}
        />
      )}
    />
  );
}
