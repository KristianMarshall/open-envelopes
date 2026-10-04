const autocompleteEditCellSx = {
  height: "100%",
  fontSize: "inherit",
  "& .MuiFormControl-root": {
    height: "100%",
  },
  "& .MuiInputBase-root": {
    height: "100%",
    fontSize: "inherit",
  },
  "& .MuiInput-root::before, & .MuiInput-root::after": {
    display: "none",
  },
  "& .MuiInput-root.MuiInputBase-sizeSmall .MuiInput-input": {
    paddingLeft: "9px",
  },
};

export default autocompleteEditCellSx;