# A fractional Hit Dice count is stored as a number, not as "1/2"

The rules write a fractional Hit Dice count as "1/2" or "1/4", and the sheet shows and accepts it that way, but the data stores the count as a plain number: 0.5, 0.25, 1, 2 and so on (#310). Anyone reading the stored data, in a macro, a module or the compendium source, sees `0.5` where the book says "1/2".

We chose a number because rules that look up by Hit Dice, such as monster saving throws, attack throws and morale, need to compare and order counts, and a number does that directly where a string would have to be parsed at every use. A fraction is always 1/N, so it converts both ways without loss: the sheet turns `1/N` into the number 1 ÷ N on input and back into "1/N" for display, and anything below 1 is rolled as a single Hit Die whose result is divided by N, rounded up.

## Considered Options

- **A string such as "1/2"**: matches the book, but every rule that compares counts would parse it.
- **A separate denominator field**: exact, but two fields to keep consistent for a case that appears on few creatures.
