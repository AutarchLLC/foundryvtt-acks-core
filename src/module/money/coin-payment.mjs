/**
 * How to pay an amount out of a set of coins. Pure calculation: nothing here reads or changes an actor.
 */

/** Coin values may be fractions of a copper piece; amounts are counted in hundredths of one to stay whole. */
const UNITS_PER_COPPER = 100;

/**
 * Plan how to pay exactly `amount`. Tries an exact combination first, preferring the largest coins. Without one, takes
 * the largest coins first and breaks the smallest remaining coin that covers the rest and can be changed exactly.
 * @param {TCoins[]} coins  Coins of equal value are used in the order given
 * @param {number} amount   In copper pieces
 * @return {TCoinPayment|null}  null when the exact amount cannot be paid
 */
export function planPayment(coins, amount) {
  // A stable sort, so equal values keep their order
  const sorted = coins.toSorted((a, b) => b.value - a.value);
  let owed = Math.round(amount * UNITS_PER_COPPER);
  let values = sorted.map((coin) => Math.round(coin.value * UNITS_PER_COPPER));
  // Counting in the largest unit that fits every value keeps the numbers, and the search for change, small
  const unit = values.reduce(greatestCommonDivisor, owed) || 1;
  owed /= unit;
  values = values.map((value) => value / unit);

  const quantities = sorted.map((coin) => coin.quantity);
  const toResult = (remaining, broken = null, change = []) => ({
    remaining: new Map(sorted.map((coin, index) => [coin.id, remaining[index]])),
    broken: broken?.id ?? null,
    change: change.flatMap((quantity, index) => (quantity > 0 ? [{ id: sorted[index].id, quantity }] : [])),
  });

  const exact = findExactPayment(values, quantities, owed);
  if (exact) return toResult(quantities.map((quantity, index) => quantity - exact[index]));

  let rest = owed;
  const remaining = quantities.map((quantity, index) => {
    const taken = Math.min(quantity, Math.floor(rest / values[index]));
    rest -= taken * values[index];
    return quantity - taken;
  });
  const breakable = values
    .map((value, index) => ({ value, index }))
    .filter(({ value, index }) => remaining[index] > 0 && value > rest)
    .sort((a, b) => a.value - b.value);
  for (const { value, index: brokenIndex } of breakable) {
    const change = findChange(values, value - rest);
    if (!change) continue;
    const after = remaining.map((quantity, index) => quantity + change[index] - (index === brokenIndex ? 1 : 0));
    return toResult(after, sorted[brokenIndex], change);
  }
  return null;
}

/**
 * @param {number} a
 * @param {number} b
 * @return {number}
 */
function greatestCommonDivisor(a, b) {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

/**
 * The coins that make up exactly `owed`, taking as many of the largest as possible.
 * @param {number[]} values      Whole numbers, from the largest to the smallest
 * @param {number[]} quantities  How many of each there are
 * @param {number} owed
 * @return {number[]|null}  How many of each to take
 */
function findExactPayment(values, quantities, owed) {
  // For each position, what the coins from there on are worth together and the divisor any sum of them shares
  const worth = [...values, 0].fill(0);
  const divisor = [...values, 0].fill(0);
  for (let index = values.length - 1; index >= 0; index--) {
    worth[index] = worth[index + 1] + values[index] * quantities[index];
    divisor[index] =
      quantities[index] > 0 ? greatestCommonDivisor(values[index], divisor[index + 1]) : divisor[index + 1];
  }
  const deadEnds = new Set();

  const search = (index, rest) => {
    if (rest === 0) return values.slice(index).fill(0);
    if (rest > worth[index] || rest % divisor[index] !== 0) return null;
    const key = `${index}:${rest}`;
    if (deadEnds.has(key)) return null;
    for (let taken = Math.min(quantities[index], Math.floor(rest / values[index])); taken >= 0; taken--) {
      const left = rest - taken * values[index];
      // Taking fewer only leaves more for the smaller coins to cover
      if (left > worth[index + 1]) break;
      const others = search(index + 1, left);
      if (others) return [taken, ...others];
    }
    deadEnds.add(key);
    return null;
  };
  return search(0, owed);
}

/**
 * The fewest coins that make up exactly `amount`, with no limit on how many of each.
 * @param {number[]} values  Whole numbers, from the largest to the smallest
 * @param {number} amount
 * @return {number[]|null}  How many of each to give
 */
function findChange(values, amount) {
  // For every sum up to the amount, the fewest coins that make it and the last coin added
  const fewest = new Array(amount + 1).fill(Infinity);
  const lastCoin = new Array(amount + 1).fill(-1);
  fewest[0] = 0;
  for (let sum = 1; sum <= amount; sum++) {
    for (const [index, value] of values.entries()) {
      if (value <= sum && fewest[sum - value] + 1 < fewest[sum]) {
        fewest[sum] = fewest[sum - value] + 1;
        lastCoin[sum] = index;
      }
    }
  }
  if (fewest[amount] === Infinity) return null;

  const change = values.map(() => 0);
  for (let sum = amount; sum > 0; sum -= values[lastCoin[sum]]) change[lastCoin[sum]]++;
  return change;
}
