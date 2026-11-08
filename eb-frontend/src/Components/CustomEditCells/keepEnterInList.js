// Autocomplete's onKeyDown. While the list is open, Enter picks the
// highlighted option; stop it reaching the grid, which would also end row
// editing and save the row. With the list closed, Enter saves the row as in
// any other cell.
export default function keepEnterInList(event) {
  if (
    event.key === "Enter" &&
    event.target.getAttribute("aria-expanded") === "true"
  )
    event.stopPropagation();
}
