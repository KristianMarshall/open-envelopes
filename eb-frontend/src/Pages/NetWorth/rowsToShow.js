// The rows the Net Worth grid shows when the items changed and the loader's
// entries replace its own. The loader's response can be older than an entry
// added on this page, so these are kept as well:
// - entries still being added (`newRow` true)
// - entries added and saved (`newRow` false) that the response doesn't have,
//   unless their item was deleted
export default function rowsToShow(loadedRows, gridRows, netWorthCategoryMap) {
  const loadedIDs = new Set(loadedRows.map((row) => row.netWorthID));
  const keptRows = gridRows.filter((row) => {
    if (row.newRow) return true;
    const item = netWorthCategoryMap[row.netWorthCatID];
    return (
      row.newRow === false &&
      !loadedIDs.has(row.netWorthID) &&
      item &&
      !item.netWorthCatDeleted
    );
  });
  return [...loadedRows, ...keptRows];
}
