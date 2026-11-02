import { Button, Tooltip, useMediaQuery, useTheme } from "@mui/material";
import { ToolbarButton } from "#mui-x/dataGrid";

/**
 * A grid toolbar action. It shows its label from the sm breakpoint up; below
 * that it is an icon (a toolbar full of labels doesn't fit a phone), keeping
 * the label as its accessible name and tooltip.
 *
 * `description` is extra text for the tooltip, e.g. what the action requires.
 * `compactIcon` replaces `Icon` in the icon-only form, for actions whose
 * labels are what tell them apart.
 */
export default function ToolbarActionButton({
  label,
  Icon,
  compactIcon: CompactIcon = Icon,
  onClick,
  description,
  size,
}) {
  const theme = useTheme();
  const iconOnly = useMediaQuery(theme.breakpoints.down("sm"));

  const button = iconOnly ? (
    <ToolbarButton aria-label={label} onClick={onClick}>
      <CompactIcon fontSize="small" />
    </ToolbarButton>
  ) : (
    <ToolbarButton
      render={(props) => (
        <Button
          {...props}
          startIcon={<Icon />}
          size={size}
          onClick={(event) => {
            props.onClick?.(event);
            onClick(event);
          }}
        >
          {label}
        </Button>
      )}
    />
  );

  const title = iconOnly
    ? description
      ? `${label}: ${description}`
      : label
    : (description ?? "");

  return (
    // describeChild: the tooltip describes the button, its name stays the label
    <Tooltip placement="top" describeChild title={title} arrow>
      {button}
    </Tooltip>
  );
}
