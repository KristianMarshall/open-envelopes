// How a reply's sources (the pages a web search's answer cites) show in the
// assistant's chat: one folded line, "3 sources", that opens to the list of
// links (a new tab each). toMuiMessages merges a message's `source-url` parts
// into one `data-sources` part (its data is `{ sources: [{ url, title }] }`,
// each address once) and AssistantPanel passes this as that part's renderer.
import { Box, Link } from "@mui/material";
import { summarySx } from "./detailsSummary";

// The page's site, shown beside its title, or alone when it has none
const siteOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export default function SourcesPartRenderer({ part }) {
  const { sources } = part.data;
  return (
    <Box component="details" sx={{ my: 0.5, fontSize: "caption.fontSize" }}>
      <Box component="summary" sx={summarySx}>
        {sources.length === 1 ? "1 source" : `${sources.length} sources`}
      </Box>
      <Box
        component="ul"
        sx={{ m: 0, ml: 1, pl: 1.25, borderLeft: 1, borderColor: "divider", listStyle: "none" }}
      >
        {sources.map(({ url, title }) => (
          <Box component="li" key={url} sx={{ py: 0.25, overflowWrap: "anywhere" }}>
            <Link href={url} target="_blank" rel="noreferrer noopener">
              {title || siteOf(url)}
            </Link>
            {title && (
              <Box component="span" sx={{ color: "text.secondary" }}>
                {` · ${siteOf(url)}`}
              </Box>
            )}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
