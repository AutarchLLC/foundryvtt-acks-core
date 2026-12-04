# A fractional Hit Dice count is stored as a count and a divisor

The rules write a fractional Hit Dice count as "1/2" or "1/4", and the sheet shows and accepts it that way in one box. The data stores it as two whole numbers: `count` and `divisor` (#310, #312). HD 3 is count 3, divisor 1. HD 1/2 is count 1, divisor 2. A fraction is always 1/N, so a divisor above 1 is valid only with a count of 1; any other combination is rejected.

We chose two whole numbers because they are exactly what the book says, with no rounding: anyone reading the stored data, in a macro, a module or the compendium source, sees `divisor: 2` where the book says "1/2". The roll reads them directly: a divisor above 1 rolls a single Hit Die and divides the result by it, rounded up.

The count as the rules write it, "3" or "1/2", is derived on load as `hitDice.countText`. The sheet shows it, and rules that look up by Hit Dice, such as monster saving throws, attack throws and morale, can use it as a table key. A rule that has to order counts can work out count ÷ divisor where it needs it.

## Considered Options

- **One number, 1 ÷ N for a fraction** (0.5, 0.25): orders directly, but needs a custom field to parse "1/2", a rounding tolerance to recognise 1/N, and stored data that reads `0.5` where the book says "1/2". This was the first design; we replaced it before release.
- **A string such as "1/2"**: matches the book, but every rule that reads the count would parse it, and the roll would too.
