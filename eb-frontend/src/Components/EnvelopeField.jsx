import { Autocomplete, TextField } from "@mui/material";
import useCategoryBalances from "../Hooks/useCategoryBalances";
import useStableOption from "../Hooks/useStableOption";
import { leftText } from "../utils/common";
import useEnvelopeOptions from "./useEnvelopeOptions";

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
  const envelopeOptions = useEnvelopeOptions(categoryGroupMap);
  const categoryBalances = useCategoryBalances();
  const selected = useStableOption(
    options.find((option) => option.categoryID === value),
    "categoryID",
    "categoryName",
  );
  const balance = categoryBalances.find(
    ({ categoryID }) => categoryID === value,
  )?.Balance;
  const hint = [balance !== undefined && leftText(balance), note]
    .filter(Boolean)
    .join(" · ");

  return (
    <Autocomplete
      {...envelopeOptions}
      autoHighlight
      disableClearable
      openOnFocus
      value={selected}
      onChange={(_event, option) => onChange(option.categoryID)}
      options={options}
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
