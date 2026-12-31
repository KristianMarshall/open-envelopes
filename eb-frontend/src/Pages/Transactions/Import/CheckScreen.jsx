import { useEffect, useId, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Link,
  Typography,
} from "@mui/material";
import { ArrowDropDown, CheckCircle, Info } from "@mui/icons-material";
import AmountField from "../../../Components/AmountField";
import { formatMoney } from "../../../utils/common";
import { countLimit } from "../../../utils/countLimit";
import { LIMITS } from "../../../utils/limits";
import EnvelopeMenu from "./EnvelopeMenu";
import Money from "./Money";
import { dayText, errorsText } from "./importText";
import { MAX_ROWS } from "./reviewImport";
import { topEnvelopes } from "./suggestEnvelopes";

// The places asked about one by one; the rest share a line until opened
const PLACES_SHOWN = 4;

const times = (count) => (count === 1 ? "once" : `${count} times`);
// The list opens below the button, often out of view
const scrollToTop = (element) => element?.scrollIntoView({ block: "start" });
const plural = (count, one, many) => (count === 1 ? one : many);

/**
 * The screen every import ends on: what the account will be, the places that
 * need an envelope, transactions that may be there already, and the whole list
 * for whoever wants it. `review` is from reviewImport, `answers` what it was
 * given, which this screen changes with `onAnswer(changes)`.
 */
export default function CheckScreen({
  account,
  review,
  answers,
  errors,
  budget,
  balanceText,
  onBalanceText,
  onAnswer,
  onFixColumns,
}) {
  const { categories, categoryGroupMap, categoryMap, transactions } = budget;
  const [showPlaces, setShowPlaces] = useState(false);
  const [showAll, setShowAll] = useState(false);
  // { anchorEl, selected, pick }: the envelope menu, for whoever opened it
  const [menu, setMenu] = useState(null);
  const top = useMemo(
    () =>
      topEnvelopes(
        categories,
        transactions.map(({ categoryID }) => categoryID),
      ),
    [categories, transactions],
  );

  // The import button says so
  const tooMany = review.added.length > MAX_ROWS;
  useEffect(() => {
    if (tooMany) countLimit(LIMITS.tooManyTransactions);
  }, [tooMany]);

  const include = (rows, included) => ({
    ...answers.included,
    ...Object.fromEntries(rows.map(({ index }) => [index, included])),
  });
  const rowsOf = (places) => places.flatMap((place) => place.rows);
  const choose = (places, categoryID) =>
    onAnswer({
      places: {
        ...answers.places,
        ...Object.fromEntries(places.map(({ place }) => [place, categoryID])),
      },
      // An envelope for a place that was left out brings it back
      included: include(rowsOf(places.filter(({ leftOut }) => leftOut)), true),
    });
  const leaveOut = (places, leftOut) =>
    onAnswer({ included: include(rowsOf(places), !leftOut) });

  // One more place than fits isn't worth a line of its own
  const folds = !showPlaces && review.toChoose.length > PLACES_SHOWN + 1;
  const places = folds
    ? review.toChoose.slice(0, PLACES_SHOWN)
    : review.toChoose;
  const rest = folds ? review.toChoose.slice(PLACES_SHOWN) : [];
  const restChoices = new Set(rest.map(({ categoryID }) => categoryID));

  const picker = (name, chosen, categoryID) => {
    const leftOut = chosen.every((place) => place.leftOut);
    const selected = leftOut ? null : categoryID;
    const pick = (id) => choose(chosen, id);
    return (
      <EnvelopePicker
        name={name}
        top={top}
        categoryID={selected}
        categoryMap={categoryMap}
        leftOut={leftOut}
        onPick={pick}
        onMore={(anchorEl) => setMenu({ anchorEl, selected, pick })}
        onLeaveOut={() => leaveOut(chosen, !leftOut)}
      />
    );
  };

  return (
    <>
      <Balance
        account={account}
        review={review}
        balanceText={balanceText}
        onBalanceText={onBalanceText}
      />
      {errors.length > 0 && (
        <Alert severity="warning">{errorsText(errors)}</Alert>
      )}

      {review.toChoose.length > 0 && (
        <Box component="section">
          <Heading text="The app remembers what you choose.">
            {review.toChoose.length === 1
              ? "Where does this go?"
              : "Where do these go?"}
          </Heading>
          {places.map((place) => (
            <Item
              key={place.place}
              title={place.name}
              text={`${times(place.count)}, ${formatMoney(place.total)}`}
            >
              {picker(place.name, [place], place.categoryID)}
            </Item>
          ))}
          {rest.length > 0 && (
            <Item
              title={`${rest.length} more places`}
              text={
                <Link
                  component="button"
                  variant="body2"
                  onClick={() => setShowPlaces(true)}
                >
                  Show them
                </Link>
              }
            >
              {picker(
                `${rest.length} more places`,
                rest,
                restChoices.size === 1 ? [...restChoices][0] : null,
              )}
            </Item>
          )}
        </Box>
      )}

      {review.maybes.length > 0 && (
        <Box component="section">
          <Heading>
            {review.maybes.length === 1
              ? "Did you already add this?"
              : "Did you already add these?"}
          </Heading>
          {review.maybes.map((row) => (
            <Item
              key={row.index}
              title={`${row.vendorName || row.memo}, ${formatMoney(row.amount)}`}
              text={maybeText(row, categoryMap)}
            >
              <Pill
                selected={!row.included}
                onClick={() => onAnswer({ included: include([row], false) })}
              >
                Yes, same one
              </Pill>
              <Pill
                selected={row.included}
                onClick={() => onAnswer({ included: include([row], true) })}
              >
                No, add it
              </Pill>
            </Item>
          ))}
        </Box>
      )}

      <Box
        sx={{ bgcolor: "action.hover", borderRadius: 2, px: 2, pt: 1.5, pb: 1 }}
      >
        <Typography variant="body2">
          {review.added.length} new{" "}
          {plural(review.added.length, "transaction", "transactions")}.
        </Typography>
        {review.leftOut > 0 && (
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            You left out {review.leftOut}. Changed your mind later? Add the same
            file again.
          </Typography>
        )}
        {review.alreadyHere > 0 && (
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {review.alreadyHere}{" "}
            {plural(
              review.alreadyHere,
              "is already here, so it is",
              "are already here, so they are",
            )}{" "}
            left out.
          </Typography>
        )}
        {review.posted.length > 0 && (
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {review.posted.length} pending here{" "}
            {plural(review.posted.length, "has", "have")} gone through, so{" "}
            {plural(review.posted.length, "it stops", "they stop")} being
            pending.
          </Typography>
        )}
        {review.history > 0 && (
          <Typography variant="body2" sx={{ mt: 0.5 }}>
            {review.history}{" "}
            {plural(review.history, "is history: it", "are history: they")}{" "}
            happened before {dayText(review.balanceDate)}, the day of{" "}
            {account.accountName}
            &rsquo;s starting balance. Today&rsquo;s balances stay as they are.
          </Typography>
        )}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            mx: -1,
            mt: 0.5,
          }}
        >
          <Button
            size="small"
            aria-expanded={showAll}
            onClick={() => setShowAll(!showAll)}
          >
            {showAll ? "Hide the transactions" : "See every transaction"}
          </Button>
          <Button size="small" onClick={onFixColumns}>
            Fix the columns
          </Button>
        </Box>
      </Box>

      {showAll && (
        <Box ref={scrollToTop} sx={{ scrollMarginTop: "56px" }}>
          <Heading text="Untick what you don't want to add. Tap an envelope to change it.">
            Every transaction in the file
          </Heading>
          {review.rows.map((row) => (
            <TransactionLine
              key={row.index}
              row={row}
              categoryName={categoryMap[row.categoryID]?.categoryName}
              onInclude={(included) =>
                onAnswer({ included: include([row], included) })
              }
              onEnvelope={(anchorEl) =>
                setMenu({
                  anchorEl,
                  selected: row.categoryID,
                  pick: (categoryID) =>
                    onAnswer({
                      envelopes: {
                        ...answers.envelopes,
                        [row.index]: categoryID,
                      },
                    }),
                })
              }
            />
          ))}
        </Box>
      )}

      {menu && (
        <EnvelopeMenu
          anchorEl={menu.anchorEl}
          selected={menu.selected}
          categories={categories}
          categoryGroupMap={categoryGroupMap}
          onPick={(categoryID) => {
            menu.pick(categoryID);
            setMenu(null);
          }}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  );
}

// Where one that may be here already is, and its amount when that would change
function maybeText({ date, amount, duplicate }, categoryMap) {
  const { transactionMemo, categoryID, transactionDate, transactionAmt } =
    duplicate.transaction;
  const name = transactionMemo || categoryMap[categoryID]?.categoryName;
  const isOther = transactionAmt !== amount;
  const here = [
    name,
    ...(isOther ? [formatMoney(transactionAmt)] : []),
    dayText(transactionDate),
  ].join(", ");
  return `Bank: ${dayText(date)}. Here: ${here}.${isOther ? ` It becomes ${formatMoney(amount)}.` : ""}`;
}

// What the account will be, and whether that is what the bank says
function Balance({ account, review, balanceText, onBalanceText }) {
  if (review.asksBalance)
    return (
      <Box component="section">
        <Heading text="Its balance on your bank's site or app. For a card you owe on, below zero.">
          How much is in {account.accountName} today?
        </Heading>
        <AmountField
          label="Balance today"
          value={balanceText}
          onChange={onBalanceText}
        />
      </Box>
    );

  const { offBy } = review;
  return (
    <Box component="section" sx={{ textAlign: "center" }}>
      <Typography sx={{ color: "text.secondary" }}>
        {account.accountName} will be
      </Typography>
      <Typography
        sx={{ fontSize: "2.5rem", fontWeight: 500, lineHeight: 1.25 }}
      >
        {formatMoney(review.after)}
      </Typography>
      {offBy === 0 && (
        <Verdict Icon={CheckCircle} color="success.main">
          Matches your bank&rsquo;s file
        </Verdict>
      )}
      {Boolean(offBy) && (
        <Verdict Icon={Info} color="warning.main">
          {formatMoney(Math.abs(offBy))} {offBy > 0 ? "more" : "less"} than in
          your bank&rsquo;s file
        </Verdict>
      )}
      {offBy === null && (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {review.fromFile
            ? "From your bank's file"
            : `It is ${formatMoney(review.current)} now. Does the new amount match your bank?`}
        </Typography>
      )}
    </Box>
  );
}

function Verdict({ Icon, color, children }) {
  return (
    <Typography
      sx={{
        color,
        fontWeight: 500,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 0.75,
      }}
    >
      <Icon fontSize="small" />
      <span>{children}</span>
    </Typography>
  );
}

function Heading({ children, text }) {
  return (
    <Box sx={{ mb: 1.5 }}>
      <Typography variant="h6" component="h3" sx={{ fontSize: "1.1rem" }}>
        {children}
      </Typography>
      {text && (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {text}
        </Typography>
      )}
    </Box>
  );
}

// A line to answer: what it is about, then its buttons (below it on a phone)
function Item({ title, text, children }) {
  return (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: 2,
        rowGap: 1,
        py: 1.25,
        borderTop: 1,
        borderColor: "divider",
      }}
    >
      <Box sx={{ flex: "1 1 180px", minWidth: 0 }}>
        <Typography
          variant="body2"
          sx={{ fontWeight: 500, overflowWrap: "anywhere" }}
        >
          {title}
        </Typography>
        <Typography
          variant="body2"
          component="div"
          sx={{ color: "text.secondary" }}
        >
          {text}
        </Typography>
      </Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>{children}</Box>
    </Box>
  );
}

function Pill({ selected, children, ...props }) {
  return (
    <Chip
      clickable
      label={children}
      color={selected ? "primary" : "default"}
      variant={selected ? "filled" : "outlined"}
      aria-pressed={selected}
      sx={{ height: 40, borderRadius: 5, maxWidth: 200 }}
      {...props}
    />
  );
}

// The envelopes used most as buttons, every other one under More, and not
// adding it at all
function EnvelopePicker({
  name,
  top,
  categoryID,
  categoryMap,
  leftOut,
  onPick,
  onMore,
  onLeaveOut,
}) {
  const other =
    categoryID && !top.some((category) => category.categoryID === categoryID)
      ? categoryMap[categoryID]?.categoryName
      : null;
  return (
    <>
      {top.map((category) => (
        <Pill
          key={category.categoryID}
          selected={category.categoryID === categoryID}
          aria-label={`${name}: ${category.categoryName}`}
          onClick={() => onPick(category.categoryID)}
        >
          {category.categoryName}
        </Pill>
      ))}
      <Pill
        selected={Boolean(other)}
        aria-label={`${name}: ${other ?? "more envelopes"}`}
        aria-haspopup="dialog"
        icon={<ArrowDropDown />}
        onClick={(event) => onMore(event.currentTarget)}
      >
        {other ?? "More"}
      </Pill>
      <Pill
        selected={leftOut}
        aria-label={`${name}: leave out`}
        onClick={onLeaveOut}
      >
        Leave out
      </Pill>
    </>
  );
}

function TransactionLine({ row, categoryName, onInclude, onEnvelope }) {
  const description = row.vendorName || row.memo || "No description";
  const left = row.duplicate?.sure ? "Already here" : "Left out";
  const checkboxId = useId();
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        py: 0.75,
        borderTop: 1,
        borderColor: "divider",
        opacity: row.included ? 1 : 0.6,
      }}
    >
      <Checkbox
        id={checkboxId}
        checked={row.included}
        onChange={(event) => onInclude(event.target.checked)}
        slotProps={{
          input: {
            "aria-label": `Add ${description}, ${dayText(row.date)}, ${formatMoney(row.amount)}`,
          },
        }}
      />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          variant="body2"
          noWrap
          component="label"
          htmlFor={checkboxId}
          sx={{ display: "block", cursor: "pointer" }}
        >
          {description}
        </Typography>
        <Typography
          variant="body2"
          component="div"
          sx={{ color: "text.secondary" }}
        >
          {dayText(row.date)}
          {" · "}
          {row.included ? (
            <Link
              component="button"
              variant="body2"
              color={categoryName ? "primary" : "error"}
              aria-haspopup="dialog"
              onClick={(event) => onEnvelope(event.currentTarget)}
            >
              {categoryName ?? "Needs an envelope"}
            </Link>
          ) : (
            left
          )}
        </Typography>
      </Box>
      <Money amount={row.amount} />
    </Box>
  );
}
