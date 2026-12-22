import { Button, Tooltip } from "@mui/material";
import { ToolbarButton } from "#mui-x/dataGrid";
import usePageMediaQuery from "../Hooks/usePageMediaQuery";

/**
 * A grid toolbar action. It shows its label from the sm breakpoint up; below
 * that it is an icon (a toolbar full of labels doesn't fit a phone), keeping
 * the label as its accessible name and tooltip.
 *
 * `description` is extra text for the tooltip, e.g. what the action requires.
 * `disabled` turns the button off, e.g. while its action runs. It is
 * `disabled` in the labelled form and `aria-disabled` in the icon form: the
 * tooltip needs an enabled child, and an `aria-disabled` button still counts
 * as disabled for assistive technology.
 *
 * `compactIcon` replaces `Icon` in the icon-only form, for actions whose
 * labels are what tell them apart.
 *
 * `tour` names the button for the getting-started tour (`data-tour`,
 * Components/GettingStarted/tours.js).
 */
export default function ToolbarActionButton({
  label,
  Icon,
  compactIcon: CompactIcon = Icon,
  onClick,
  description,
  size,
  disabled = false,
  tour,
}) {
  const iconOnly = usePageMediaQuery("down", "sm");

  const button = iconOnly ? (
    <ToolbarButton
      aria-label={label}
      data-tour={tour}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
    >
      <CompactIcon fontSize="small" />
    </ToolbarButton>
  ) : (
    <ToolbarButton
      render={(props) => (
        <Button
          {...props}
          data-tour={tour}
          startIcon={<Icon />}
          size={size}
          disabled={disabled}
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
