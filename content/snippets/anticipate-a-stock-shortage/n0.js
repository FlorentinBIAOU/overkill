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
 * {day: '2026-11-30', sold: 3, left: 12} (left = stock at closing). Add
 * skip: true to a day that says nothing about ordinary demand (promotion,
 * closure). Only the last 56 entries are read.
 * leadDays: days taken by past deliveries (one value if that is all you have;
 * then its variation counts as zero). If you only order on fixed days, add the
 * wait to each value.
 * onOrder: [{qty: 24, due_in_days: 3}]. A late order (negative) is counted
 * apart and not trusted.
 *
 * One very large sale among small ones inflates the safety stock, and so the
 * reorder point: mark that day skip: true if it will not come back.
 *
 * A day with nothing sold and nothing left is not a day with no demand: it is
 * ignored. A day that sold out during the day is kept, although demand was
 * probably higher. A recorded stock that is simply wrong is believed: only a
 * sudden stop in sales is flagged. The result is a number of days, never a date, and a status
 * that says when the data is not enough.
 */

const WINDOW = 56;
const MIN_DAYS = 28;

const isNumber = (value) => typeof value === 'number' && value > -1e12 && value < 1e12;
const mean = (values) => values.reduce((total, v) => total + v, 0) / values.length;
const stdev = (values, m = mean(values)) =>
  Math.sqrt(values.reduce((total, v) => total + (v - m) ** 2, 0) / (values.length - 1));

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
  const out = { status: '', reason: '', usable_days: 0, rate: null, reorder_point: null,
    cover_days: null, late_orders: onOrder.filter((o) => o.due_in_days < 0).length };
  const say = (status, reason) => ({ ...out, status, reason });

  if (!isNumber(stock)) return say('bad_data', 'stock is missing or is not a number');
  if (stock < 0) return say('bad_data', 'recorded stock is negative: count the shelf');
  if (stock === 0) return say('out_of_stock', 'nothing left on the shelf');
  const lines = days.slice(-WINDOW).map(read);
  if (lines.includes(null)) return say('bad_data', 'a history line is not a day with its sales and closing stock');
  if (lines.some((line, i) => i > 0 && line[0] - lines[i - 1][0] !== 1)) {
    return say('bad_data', 'a day is missing from the history or out of order');
  }
  const sales = lines.filter(([, sold, left, skip]) => !skip && (sold > 0 || left > 0)).map((line) => line[1]);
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
  const rate = mean(sales);
  const lead = mean(leadDays);
  const spread = leadDays.length > 1 ? stdev(leadDays) : 0;
  const safety = z * Math.sqrt(lead * stdev(sales) ** 2 + (rate * spread) ** 2);
  const point = Math.ceil(rate * lead + safety - 1e-9);
  Object.assign(out, { rate: Math.floor(rate * 100 + 0.5) / 100, reorder_point: point,
    cover_days: Math.floor((stock / rate) * 10) / 10 });
  const coming = onOrder.filter((o) => o.due_in_days >= 0).sort((a, b) => a.due_in_days - b.due_in_days);
  if (stock + coming.reduce((total, o) => total + o.qty, 0) <= point) {
    return say('order_now', 'stock and open orders are at or below the reorder point');
  }
  let available = stock;
  for (const { due_in_days: due, qty } of coming) {
    if (available < rate * due) {
      return say('short_before_delivery', 'stock runs out before an open order arrives, at the average rate');
    }
    available += qty;
  }
  return say('ok', 'above the reorder point at the average rate');
}
