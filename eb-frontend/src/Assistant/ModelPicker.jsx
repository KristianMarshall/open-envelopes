// The model picker in the chat composer, like the one in VS Code's Copilot
// chat: the models grouped by provider, switchable at any point in the
// conversation (the choice is kept by modelChoice.js). Hidden when there is
// only one model.
import { ListSubheader, MenuItem, Select } from "@mui/material";

// Select takes its groups as a flat list of headings and items
const groupedItems = (models) => {
  const items = [];
  let provider;
  for (const model of models) {
    if (model.provider !== provider) {
      provider = model.provider;
      items.push(<ListSubheader key={`group-${provider}`}>{provider}</ListSubheader>);
    }
    items.push(
      <MenuItem key={model.id} value={model.id}>
        {model.label}
      </MenuItem>,
    );
  }
  return items;
};

export default function ModelPicker({ models, value, onChange }) {
  if (models.length < 2) return null;
  return (
    <Select
      size="small"
      variant="standard"
      disableUnderline
      value={value}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{ input: { "aria-label": "Model" } }}
      sx={{ minWidth: 0, maxWidth: 200, fontSize: "0.875rem" }}
    >
      {groupedItems(models)}
    </Select>
  );
}
