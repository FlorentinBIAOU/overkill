/**
 * Warn before an item runs out: reorder point and safety stock.
 *
 * Rung N0. No dependency.
 *
 * reorder point = average daily sales x lead time + safety stock, with the
 * safety stock of the textbook formula for variable demand and variable lead
 * time: z x sqrt(lead x sdSales^2 + (rate x sdLead)^2). It assumes both are
 * roughly normal and independent; z = 1.65 aims at about 95 % of replenishment
 * cycles without a shortage under those assumptions, not on your shelf.
 *
 * days: one entry per calendar day, oldest first, ending yesterday:
 * {day: '2026-11-30', sold: 3, left: 12} (left = stock at closing). That the
 * last day really is yesterday is not checked. Only the last 56 entries are
 * read. Add skip: true to a day that says nothing about ordinary demand: a
 * promotion, a holiday, a one-off closure. A day closed every week can be left at
 * zero sales or marked skip: marked so three weeks out of four or more, it counts
 * as a day without sales, since lead times run through it. If the shelf is empty
 * on that day, mark it: unmarked, it would be read as a shortage. Marked inside a
 * long closure too, those days lower the average a little.
 * leadDays: calendar days, closed ones included, taken by past deliveries (one
 * value if that is all you have; then its variation counts as zero). If you only
 * order on fixed days, add the wait to each value.
 * onOrder: [{qty: 24, due_in_days: 3}], in calendar days, today being the first.
 * A late order (negative) is counted apart and not trusted.
 *
 * rate and cover_days are averages over calendar days, open or not. Only the wait
 * for an open order is added up day by day, with the usual sales of each weekday.
 *
 * One very large sale among small ones inflates the safety stock, and so the
 * reorder point: mark that day skip: true if it will not come back.
 *
 * A day with nothing sold and nothing left is not a day with no demand: it is
 * ignored. A day that sold out during the day is kept, although demand was
 * probably higher. A recorded stock that is simply wrong is believed: only a
 * sudden stop in sales is flagged. The result is a number of days, never a date,
 * and a status that says when the data is not enough. One unreadable line stops
 * the whole item, a negative sale (a return) included: « bad_line » counts from 1.
 */

const WINDOW = 56;
const MIN_DAYS = 28;
const HAIR = 1e-12; // sales by weight: 7 / 0.7 has to give 10 days, whatever the last binary digit says

const isNumber = (value) => typeof value === 'number' && value > -1e12 && value < 1e12;
const sum = (values) => values.reduce((total, v) => total + v, 0);
const mean = (values) => sum(values) / values.length;
const stdev = (values, m = mean(values)) =>
  Math.sqrt(sum(values.map((v) => (v - m) ** 2)) / (values.length - 1));

/** [day number, sold, left, skip], or null when the line cannot be trusted. */
function read(line) {
  const { day, sold, left, skip } = line ?? {};
  if (typeof day !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day) || day < '0001') return null;
  if (!(isNumber(sold) && isNumber(left) && sold >= 0 && left >= 0)) return null;
  const time = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day) return null;
  return [time / 86400000, sold, left, skip === true];
}

export function checkStock(days, stock, leadDays, { onOrder = [], z = 1.65 } = {}) {
  if (!(isNumber(z) && z >= 0)) throw new RangeError('z must be a number, zero or more');
  if (!leadDays.every((v) => isNumber(v) && v >= 0)) throw new RangeError('lead_days must be numbers of days, zero or more');
  if (!onOrder.every((o) => isNumber(o.qty) && o.qty > 0 && isNumber(o.due_in_days))) {
    throw new RangeError('each open order needs a positive qty and a due_in_days');
  }
  const out = { status: '', reason: '', bad_line: null, usable_days: 0, rate: null, reorder_point: null,
    cover_days: null, late_orders: onOrder.filter((o) => o.due_in_days < 0).length };
  const say = (status, reason, line = null) => ({ ...out, status, reason, bad_line: line });

  if (!isNumber(stock)) return say('bad_data', 'stock is missing or is not a number');
  if (stock < 0) return say('bad_data', 'recorded stock is negative: count the shelf');
  if (stock === 0) return say('out_of_stock', 'nothing left on the shelf');
  const lines = days.slice(-WINDOW).map(read);
  const first = days.length - lines.length + 1;
  if (lines.includes(null))
    return say('bad_data', 'a history line is not a day with its sales and closing stock', first + lines.indexOf(null));
  const gap = lines.findIndex((line, i) => i > 0 && line[0] - lines[i - 1][0] !== 1);
  if (gap > 0) return say('bad_data', 'a day is missing from the history or out of order', first + gap);
  const kept = lines.filter(([, sold, left, skip]) => !skip && (sold > 0 || left > 0));
  let sales = kept.map((line) => line[1]);
  out.usable_days = sales.length;
  if (sales.length < MIN_DAYS) return say('not_enough_data', 'fewer than 28 usable days of sales');
  if (!sales.some((sold) => sold > 0)) return say('not_enough_data', 'no sale on any usable day');
  const quiet = [...sales].reverse().findIndex((sold) => sold > 0);
  const before = sales.slice(0, sales.length - quiet);
  // Would this many days without a sale be a fluke for this item? Under 1 %: say so.
  if (quiet >= 3 && (before.filter((s) => s === 0).length / before.length) ** quiet < 0.01) {
    return say('check_shelf', 'no sale lately on an item that usually sells: count the shelf');
  }
  if (leadDays.length === 0) return say('not_enough_data', 'no supplier lead time given');
  // Skipped with no sale on the same weekday, three weeks out of four: closed every week, so a day at zero.
  const shut = lines.filter(([, sold, , skip]) => skip && sold === 0);
  const weekly = ([day, , , skip]) => skip && shut.filter((s) => (s[0] - day) % 7 === 0).length >= (0.75 * lines.length) / 7;
  kept.push(...lines.filter(weekly).map(([day]) => [day, 0]));
  sales = kept.map((line) => line[1]);
  const rate = mean(sales);
  const lead = mean(leadDays);
  const spread = leadDays.length > 1 ? stdev(leadDays) : 0;
  const safety = z * Math.sqrt(lead * stdev(sales) ** 2 + (rate * spread) ** 2);
  const point = Math.ceil((rate * lead + safety) * (1 - HAIR));
  Object.assign(out, { rate: Math.floor((rate * 100 + 0.5) * (1 + HAIR)) / 100, reorder_point: point,
    cover_days: Math.floor((stock / rate) * 10 * (1 + HAIR)) / 10 });
  const coming = onOrder.filter((o) => o.due_in_days >= 0).sort((a, b) => a.due_in_days - b.due_in_days);
  if ((stock + sum(coming.map((o) => o.qty))) * (1 - HAIR) <= point) {
    return say('order_now', 'stock and open orders are at or below the reorder point');
  }
  let available = stock;
  const today = lines.at(-1)[0] + 1;
  const usual = Array.from({ length: 7 }, (_, i) => {
    const same = kept.filter(([day]) => (day - today - i) % 7 === 0).map((line) => line[1]);
    return mean(same.length ? same : sales);
  });
  for (const { due_in_days: due, qty } of coming) {
    const [weeks, rest] = [Math.floor(Math.ceil(due) / 7), Math.ceil(due) % 7];
    if (available < (weeks * sum(usual) + sum(usual.slice(0, rest))) * (1 - HAIR)) {
      return say('short_before_delivery', 'stock runs out before an open order arrives, at the usual weekday sales');
    }
    available += qty;
  }
  return say('ok', 'above the reorder point at the average rate');
}
