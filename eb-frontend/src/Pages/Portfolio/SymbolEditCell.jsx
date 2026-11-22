// The activity grid's Symbol cell, like the Vendor and Envelope cells: an
// autocomplete of the securities already in the portfolio, and, as you type,
// matches from Yahoo's search (MOCK-UP: a fixed list stands in for it; phase 2
// adds `GET /api/portfolio/search`). Picking a new one adds the security.
import { useGridApiContext } from "#mui-x/dataGrid";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import { Box } from "@mui/material";
import AutocompleteEditTextField from "../../Components/CustomEditCells/AutocompleteEditTextField";
import autocompleteEditCellSx from "../../Components/CustomEditCells/autocompleteEditCellSx";
import keepEnterInList from "../../Components/CustomEditCells/keepEnterInList";
import {
  GroupHeader,
  GroupItems,
} from "../../Components/CustomEditCells/AutocompleteGroups";
import { mockHoldings } from "./mockPortfolio";

const YOURS = "Your securities";
const SEARCH = "From Yahoo Finance";

const owned = [
  ...new Map(
    mockHoldings.map((holding) => [
      holding.symbol,
      {
        symbol: holding.symbol,
        name: holding.name,
        exchange: holding.currency === "USD" ? "NASDAQ" : "TSX",
        currency: holding.currency,
        group: YOURS,
      },
    ]),
  ).values(),
];

// MOCK-UP: what Yahoo's search would answer
const searchResults = [
  {
    symbol: "XIC.TO",
    name: "iShares Core S&P/TSX Capped Composite ETF",
    exchange: "TSX",
    currency: "CAD",
  },
  {
    symbol: "XAW.TO",
    name: "iShares Core MSCI All Country World ex Canada ETF",
    exchange: "TSX",
    currency: "CAD",
  },
  {
    symbol: "VGRO.TO",
    name: "Vanguard Growth ETF Portfolio",
    exchange: "TSX",
    currency: "CAD",
  },
  {
    symbol: "XEQT.NE",
    name: "iShares Core Equity ETF Portfolio",
    exchange: "NEO",
    currency: "CAD",
  },
  {
    symbol: "VTI",
    name: "Vanguard Total Stock Market ETF",
    exchange: "NYSE Arca",
    currency: "USD",
  },
  {
    symbol: "VOO",
    name: "Vanguard S&P 500 ETF",
    exchange: "NYSE Arca",
    currency: "USD",
  },
  { symbol: "SHOP.TO", name: "Shopify Inc.", exchange: "TSX", currency: "CAD" },
].map((result) => ({ ...result, group: SEARCH }));

const filter = createFilterOptions({
  trim: true,
  stringify: (option) => `${option.symbol} ${option.name}`,
});

export function SymbolEditCell({ id, value, field, error, hasFocus }) {
  const apiRef = useGridApiContext();

  return (
    <Autocomplete
      clearOnEscape
      onKeyDown={keepEnterInList}
      autoHighlight
      size="small"
      fullWidth
      value={
        [...owned, ...searchResults].find(
          (option) => option.symbol === value,
        ) ?? null
      }
      isOptionEqualToValue={(option, selected) =>
        option.symbol === selected?.symbol
      }
      onChange={(_event, option, reason) => {
        if (reason === "blur") return;
        apiRef.current.setEditCellValue({ id, field, value: option?.symbol });
      }}
      // Yahoo is searched only once something is typed
      options={owned}
      filterOptions={(options, params) => {
        const mine = filter(options, params);
        if (params.inputValue.trim() === "") return mine;
        return [
          ...mine,
          ...filter(searchResults, params).filter(
            (result) => !mine.some((option) => option.symbol === result.symbol),
          ),
        ];
      }}
      groupBy={(option) => option.group}
      getOptionKey={(option) => option.symbol}
      getOptionLabel={(option) => option.symbol}
      slotProps={{
        listbox: { sx: { fontSize: "0.875rem" } },
        popper: { sx: { minWidth: 440 } },
      }}
      renderInput={(params) => (
        <AutocompleteEditTextField
          params={params}
          ariaLabel="Symbol"
          hasFocus={hasFocus}
          variant="standard"
          size="small"
          error={error}
        />
      )}
      renderOption={(props, option) => {
        const { key, ...optionProps } = props;
        return (
          <li key={key} {...optionProps}>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Box component="span" sx={{ fontWeight: "bold" }}>
                {option.symbol}
              </Box>
              <Box component="span" sx={{ color: "text.secondary", ml: 1 }}>
                {option.name}
              </Box>
            </Box>
            <Box
              component="span"
              sx={{ color: "text.secondary", ml: 1, flexShrink: 0 }}
            >
              {option.exchange} · {option.currency}
            </Box>
          </li>
        );
      }}
      renderGroup={(params) => (
        <li key={params.key}>
          <GroupHeader>{params.group}</GroupHeader>
          <GroupItems>{params.children}</GroupItems>
        </li>
      )}
      sx={autocompleteEditCellSx}
    />
  );
}
