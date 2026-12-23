// Lays a form section's separate blocks out in two columns on a wide page
// (from `lg`, by the page's width: usePageMediaQuery) and in one, in the order
// written, on a narrow one. A section wraps each block in <SettingsBlock
// column="left" | "right"> inside <SettingsColumns width="40rem">; `width` is
// the section's readable width (one column's on a wide page). `divider` draws a
// line above a block that follows another one in its column (in the single
// column, any block before it). Children that aren't blocks (dialogs) go last.
// A section with one block doesn't use this.
import { Box, Divider } from "@mui/material";
import { Children, Fragment, isValidElement } from "react";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";

const columnSx = { display: "flex", flexDirection: "column", gap: "var(--settings-gap)" };

// Only marks a block: SettingsColumns reads its `column` and `divider`
// eslint-disable-next-line no-unused-vars -- column and divider are read by SettingsColumns
export function SettingsBlock({ column, divider, children }) {
  return <Box sx={columnSx}>{children}</Box>;
}

const withDividers = (blocks) =>
  blocks.map((block, index) => (
    // eslint-disable-next-line @eslint-react/no-array-index-key -- a fixed list of blocks that never reorders
    <Fragment key={index}>
      {index > 0 && block.props.divider && <Divider />}
      {block}
    </Fragment>
  ));

/** @param {{ width: string, gap?: number }} props gap in spacing units (8px), 2 by default */
export default function SettingsColumns({ width, gap = 2, children }) {
  const wide = usePageMediaQuery("up", "lg");
  // eslint-disable-next-line @eslint-react/no-children-to-array -- reads each block's column and divider props; the blocks are written in place, never reordered
  const all = Children.toArray(children);
  const isBlock = (child) => isValidElement(child) && child.type === SettingsBlock;
  const blocks = all.filter(isBlock);
  const others = all.filter((child) => !isBlock(child));
  const vars = { "--settings-gap": `${gap * 8}px` };

  return (
    <>
      {wide ? (
        <Box
          sx={{
            ...vars,
            display: "grid",
            gridTemplateColumns: `repeat(2, minmax(0, ${width}))`,
            columnGap: 4,
            alignItems: "start",
          }}
        >
          {["left", "right"].map((column) => (
            <Box key={column} sx={columnSx}>
              {withDividers(blocks.filter((block) => block.props.column === column))}
            </Box>
          ))}
        </Box>
      ) : (
        <Box sx={{ ...vars, ...columnSx, maxWidth: width }}>{withDividers(blocks)}</Box>
      )}
      {others}
    </>
  );
}
