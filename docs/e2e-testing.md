# End-to-end tests

The system is tested in a real Foundry server driven by [Playwright](https://playwright.dev).
Foundry needs a licensed install, so these tests run locally, not in CI.

## One-time setup

1. Install Foundry v14 and activate your license once (any build: Electron, portable or Node.js zip).
2. `npm install`
3. Copy `e2e/foundry.config.example.json` to `e2e/foundry.config.json` (gitignored) and set:

   | Key              | Meaning                                                                                                                                                            |
   | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
   | `installPath`    | Foundry install folder: the Electron install root, a portable root, or an unzipped Node.js build.                                                                  |
   | `userDataPath`   | Optional. Folder that contains `Config/license.json`. By default the portable root and the platform's default user data folder are searched.                       |
   | `port`           | Optional, default `30001`. Keep it different from your normal Foundry port so both can run.                                                                        |
   | `browserChannel` | Optional, default `"chrome"` (your installed Chrome). `"msedge"` also works, or `""` for Playwright's bundled Chromium (`npx playwright install chromium` first). |

   Each key can also be set with an environment variable: `FOUNDRY_INSTALL_PATH`, `FOUNDRY_USER_DATA_PATH`,
   `FOUNDRY_PORT`, `FOUNDRY_BROWSER_CHANNEL`.

## Running

```bash
npm run test:e2e                      # headless
npm run test:e2e -- --headed          # watch the browser
npm run test:e2e -- --ui              # Playwright UI: pick tests, time-travel through steps
npm run test:e2e -- -g "save"         # tests whose title matches
npm run test:e2e -- e2e/tests/boot.spec.mjs   # one spec file (several paths work too)
npm run test:e2e -- --reporter=line   # compact output: a progress line, then only the failures
npx playwright show-report playwright-report
```

`--reporter=line` replaces the default list and HTML reporters for that run, so it also skips writing the
HTML report. Use it when the output is read by a script or an agent.

While working, run only the specs your change affects. Run the full suite once, before committing, with the
parallel runner below: one after another, the tests take about 13 minutes.

When you pipe the output in Bash, run `set -o pipefail` first. Without it the pipeline returns the exit code of
its last command (`grep`, `tail`, …), so a run with failed tests can look successful:

```bash
set -o pipefail
npm run test:e2e -- --reporter=line | tail -n 40
```

Playwright starts the test server itself and stops it at the end. Failed tests keep a trace and a
screenshot in `test-results/` (`npx playwright show-trace <trace.zip>`).

### The full suite in parallel

```bash
npm run test:e2e:parallel           # 4 shards, about 5 minutes
npm run test:e2e:parallel -- 2      # fewer shards for a slower machine
```

The tests of one world share one login, so `workers` in `e2e/playwright.config.mjs` must stay 1. The script instead
starts several Playwright shards, each with its own Foundry server, data folder and port (30011 and up):

- It tests the working tree, including uncommitted and untracked files. Don't edit files while it runs.
- Each server loads `src/` through links, with its own copy of the compiled packs. The script stops if a
  Foundry server has the packs of this checkout open: close that server first.
- It ends with a summary of every failed test and its error. The exit code is 1 if a test fails, or if a shard
  fails or runs no test.
- `test-results/` keeps, for each shard, the log (`shard-<n>.log`), the JSON report (`shard-<n>.json`) and the
  traces and screenshots of failed tests (`shard-<n>/`). It doesn't write the HTML report.
- The servers' folders in `.foundry-test/shards/` are deleted at the end. After a killed run, the next run
  deletes them.

## The test server

`npm run foundry:test` starts the same server by hand. It never touches your own Foundry data:

- `.foundry-test/` (gitignored) is used as Foundry's user data folder. It gets a copy of your
  `license.json` and a junction `Data/systems/acks` → this checkout's `src/`.
- The `acks-e2e` world is rebuilt on every start from `e2e/fixtures/world/`. Each subfolder there is a
  world collection (`users`, `settings`, …) of JSON documents, compiled to LevelDB with the Foundry CLI.
  Use `npm run foundry:test -- --keep` to keep the world from the previous run.
- The world has two GM users without passwords: **Gamemaster** for people and **Playwright** for the tests.
  Foundry allows one session per user, so join as Gamemaster at `http://localhost:30001` to watch while
  tests run. Expect the tests to delete world actors, items and chat messages between tests.
- Each fixture user has its own `acks-welcome-message-version-<user>.json` setting that keeps the welcome dialog
  closed. Add one with every new user.
- If the server is already running, Playwright reuses it instead of starting another.
- Before any test runs, `e2e/support/global-setup.mjs` checks that every compendium in `system.json` is open,
  and stops the run if one is not. Foundry cannot open a pack that another Foundry instance holds: close any
  instance that loads this checkout's `src/` (for example through `npm run link`), then run the tests again.
  The server's log is in `.foundry-test/Logs/`.

JS changes need a page reload (Foundry serves files with `no-store`). CSS, templates and lang files hot-reload.

## Writing tests

Tests live in `e2e/tests/*.spec.mjs` and import `test` / `expect` from `e2e/support/foundry.mjs`:

- `page` is a GM page in a freshly reset world: no scenes, world actors, items, chat messages or combats,
  no open sheets, dialogs, token HUD or notifications. World settings are not reset: a test that changes one restores it. The login is shared by all tests, because joining takes a few seconds.
- A test fails if the page throws an uncaught exception, even when its own assertions pass.
- An action such as a click fails after 10 s (`actionTimeout`), and so does a `page.waitForFunction()` without
  its own `timeout`. If a wait legitimately needs longer, pass `timeout` to that call.
- Helpers: `createActor`, `openActorSheet`, `dialog(page, title)`, `latestChatMessage`.
- `placeToken(page, actorId, { token, scene })` puts a token on the viewed scene and waits for the canvas
  to draw it. The first call in a test creates and views a scene. Use it instead of creating scenes by hand:
  the next reset deletes the scene, after any canvas draw or animation has finished.
- Find documents created together by id, `tokenId` or name, not by their position in the result: Foundry does not
  always return them in the order you listed them.
- `support/stored-data.mjs` seeds and reads documents in their stored (raw) form for migration specs:
  `storeRaw`, `readStored`, `migrateWorldFrom`, `reloadWorld`.
- `support/hirelings.mjs` has helpers for hiring specs: `dropActor`, `errorMessage`, `storedRetainer`.

Prefer `page.evaluate` against the Foundry API (`game.actors`, `actor.update`, …) for setup and data
assertions, and real clicks for the behaviour under test (sheet actions, dialogs, chat cards).
Select elements by stable hooks such as `data-action`, `data-tab` or `data-save`, not by styling classes.
