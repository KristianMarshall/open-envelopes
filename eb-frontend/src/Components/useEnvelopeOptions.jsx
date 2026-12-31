// How an Autocomplete lists envelopes: under their groups, each with what it
// has left. Spread the result on it. EnvelopeField and the CSV import use it.
import { Typography } from "@mui/material";
import useCategoryBalances from "../Hooks/useCategoryBalances";
import { usePrivacyMode } from "../Privacy/privacyMode";
import { getCurrencyColour, leftText } from "../utils/common";
import { GroupHeader, GroupItems } from "./CustomEditCells/AutocompleteGroups";

/** @param {object} categoryGroupMap - Groups by ID, for the headings */
export default function useEnvelopeOptions(categoryGroupMap) {
  // Re-renders when privacy mode flips: it shows balances
  usePrivacyMode();
  const categoryBalances = useCategoryBalances();
  return {
    isOptionEqualToValue: (option, current) =>
      option.categoryID === current?.categoryID,
    groupBy: (option) => option.catGroupID,
    getOptionLabel: (option) => option.categoryName,
    getOptionKey: (option) => option.categoryID,
    renderGroup: (params) => (
      <li key={params.key}>
        <GroupHeader>{categoryGroupMap[params.group]?.catGroupName}</GroupHeader>
        <GroupItems>{params.children}</GroupItems>
      </li>
    ),
    renderOption: (props, option) => {
      const { key, ...optionProps } = props;
      const left = categoryBalances.find(
        (balance) => balance.categoryID === option.categoryID,
      )?.Balance;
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
    },
  };
}
