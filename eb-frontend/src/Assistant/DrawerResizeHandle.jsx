// The handle on the left edge of the assistant's desktop drawer: drag it, or
// focus it and use the arrow keys (Shift for bigger steps), Home and End.
// `onResize(width)` gets the new width, already clamped
// (assistantDrawerWidth.js); the width is saved when a drag or key press ends.
import { Box } from "@mui/material";
import { useRef } from "react";
import {
  clampAssistantDrawerWidth,
  maxAssistantDrawerWidth,
  MIN_ASSISTANT_DRAWER_WIDTH,
  storeAssistantDrawerWidth,
} from "./assistantDrawerWidth";

const clamp = (width) => clampAssistantDrawerWidth(width, window.innerWidth);

export default function DrawerResizeHandle({ width, onResize }) {
  const widthRef = useRef(width);
  const dragRef = useRef(null);
  const resize = (nextWidth) => {
    widthRef.current = clamp(nextWidth);
    onResize(widthRef.current);
  };

  const start = (event) => {
    if (event.button !== 0) return;
    dragRef.current = { pointerX: event.clientX, width: clamp(width) };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const move = (event) => {
    if (!dragRef.current) return;
    resize(dragRef.current.width + dragRef.current.pointerX - event.clientX);
  };
  const finish = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    storeAssistantDrawerWidth(widthRef.current);
  };
  const keyDown = (event) => {
    const step = event.shiftKey ? 64 : 16;
    const current = clamp(width);
    const next = {
      ArrowLeft: current + step,
      ArrowRight: current - step,
      Home: MIN_ASSISTANT_DRAWER_WIDTH,
      End: maxAssistantDrawerWidth(window.innerWidth),
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    resize(next);
    storeAssistantDrawerWidth(widthRef.current);
  };

  return (
    <Box
      role="separator"
      aria-label="Resize assistant panel"
      aria-orientation="vertical"
      aria-valuemin={MIN_ASSISTANT_DRAWER_WIDTH}
      aria-valuemax={maxAssistantDrawerWidth(window.innerWidth)}
      aria-valuenow={clamp(width)}
      tabIndex={0}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onKeyDown={keyDown}
      sx={{
        display: "flex",
        flex: "0 0 12px",
        alignItems: "center",
        justifyContent: "center",
        borderRight: 1,
        borderColor: "divider",
        cursor: "col-resize",
        touchAction: "none",
        userSelect: "none",
        "&::after": {
          width: 2,
          height: 36,
          borderRadius: 1,
          bgcolor: "text.disabled",
          content: '""',
        },
        "&:hover::after, &:focus-visible::after": {
          height: 48,
          bgcolor: "primary.main",
        },
        "&:focus-visible": {
          outline: "2px solid",
          outlineColor: "primary.main",
          outlineOffset: -2,
        },
      }}
    />
  );
}
