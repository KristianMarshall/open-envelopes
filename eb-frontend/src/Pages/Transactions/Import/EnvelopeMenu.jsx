import { ListSubheader, Menu, MenuItem } from "@mui/material";

/**
 * Every open envelope in its group, to pick one from. One menu serves a whole
 * screen: `anchorEl` is the button that opened it (null closes it).
 */
export default function EnvelopeMenu({
  anchorEl,
  categories,
  categoryGroupMap,
  selected,
  onPick,
  onClose,
}) {
  const open = categories.filter((category) => !category.categoryDeleted);
  return (
    <Menu
      anchorEl={anchorEl}
      open={Boolean(anchorEl)}
      onClose={onClose}
      slotProps={{ paper: { sx: { maxHeight: 420 } } }}
    >
      {open.flatMap((category, index) => [
        category.catGroupID !== open[index - 1]?.catGroupID && (
          <ListSubheader
            key={`group-${category.catGroupID}`}
            sx={{ lineHeight: "32px" }}
          >
            {categoryGroupMap[category.catGroupID]?.catGroupName}
          </ListSubheader>
        ),
        <MenuItem
          key={category.categoryID}
          selected={category.categoryID === selected}
          onClick={() => onPick(category.categoryID)}
        >
          {category.categoryName}
        </MenuItem>,
      ])}
    </Menu>
  );
}
