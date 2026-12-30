/**
 * Run the whole e2e suite as several Playwright shards at the same time.
 *
 * All tests in one Foundry world share one login, so a single server can only run them one by one.
 * Each shard therefore gets its own Foundry server, data folder and port. All shards run the tests and
 * load the system from this checkout, including uncommitted files: a shard's system folder links to
 * src/, except for the compendium packs, which it copies because only one server can open a LevelDB pack.
 *
 * Usage: node scripts/e2e-parallel.mjs [shards]   (default 4)
 * Output: a summary with every failed test; per shard a log, a JSON report and the traces of failed
 * tests in test-results/. Exits with 1 when a test fails, or when a shard fails or runs no test.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");
const PACKS = path.join(SRC, "packs");
const RESULTS_DIR = path.join(ROOT, "test-results");
/** Holds one folder per shard, only while the shards run. */
const SHARDS_DIR = path.join(ROOT, ".foundry-test", "shards");
const PID_FILE = path.join(SHARDS_DIR, "run.pid");

const DEFAULT_SHARDS = 4;
const FIRST_PORT = 30011;
const MAX_ERROR_LINES = 15;

const require = createRequire(import.meta.url);
const PLAYWRIGHT_CLI = require.resolve("@playwright/test/cli");
// The LevelDB library that the Foundry CLI uses to compile the packs.
const { ClassicLevel } = createRequire(require.resolve("@foundryvtt/foundryvtt-cli"))("classic-level");

/** A problem the user can fix, reported without a stack trace. */
class UsageError extends Error {}

/**
 * @typedef {object} ShardResult
 * @property {number} index
 * @property {number|null} code  Exit code of Playwright
 * @property {object} [report]   Playwright's JSON report, if it wrote one
 */

/**
 * Names of the system's packs, after checking that each is compiled and that no server has it open.
 * @returns {Promise<string[]>}
 */
async function checkPacks() {
  const { packs } = JSON.parse(fs.readFileSync(path.join(SRC, "system.json"), "utf8"));
  const names = packs.map((pack) => path.basename(pack.path));

  const missing = names.filter((name) => !fs.existsSync(path.join(PACKS, name, "CURRENT")));
  if (missing.length) {
    throw new UsageError(`Packs not compiled: ${missing.join(", ")}. Run "npm run packs:sourceToDatabase" first.`);
  }

  for (const name of names) {
    // Opening takes the LevelDB lock, so it fails when a server holds the pack.
    const db = new ClassicLevel(path.join(PACKS, name), { createIfMissing: false });
    try {
      await db.open();
    } catch (error) {
      if (error.cause?.code !== "LEVEL_LOCKED") throw error;
      throw new UsageError(
        `A Foundry server has the pack "${name}" in ${PACKS} open, so it can't be copied safely. ` +
          "Close every Foundry instance that loads this checkout, then try again.",
      );
    } finally {
      await db.close();
    }
  }
  return names;
}

/**
 * Delete a folder. Links in it are removed first, so nothing they point to can be deleted.
 * @param {string} dir
 */
function removeTree(dir) {
  if (!fs.existsSync(dir)) return;
  const unlinkAll = (folder) => {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const entryPath = path.join(folder, entry.name);
      if (entry.isSymbolicLink()) fs.unlinkSync(entryPath);
      else if (entry.isDirectory()) unlinkAll(entryPath);
    }
  };
  unlinkAll(dir);
  // A server that has just been stopped can keep its files open for a moment.
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

/**
 * Claim SHARDS_DIR for this run, clearing what a killed run left behind.
 */
function claimShardsDir() {
  if (fs.existsSync(PID_FILE)) {
    const pid = Number(fs.readFileSync(PID_FILE, "utf8"));
    let running = true;
    try {
      process.kill(pid, 0);
    } catch (error) {
      running = error.code === "EPERM";
    }
    if (running) {
      throw new UsageError(
        `Another parallel run (process ${pid}) uses this checkout. If that is wrong, delete ${PID_FILE}.`,
      );
    }
  }
  try {
    removeTree(SHARDS_DIR);
  } catch (error) {
    throw new UsageError(
      `Could not delete ${SHARDS_DIR} (${error.message}). A test server of an earlier run may still be running.`,
    );
  }
  fs.mkdirSync(SHARDS_DIR, { recursive: true });
  fs.writeFileSync(PID_FILE, String(process.pid), { flag: "wx" });
}

/**
 * Build a shard's system folder: links to the folders of src/, copies of its files and packs.
 * @param {string} systemDir
 * @param {string[]} packs
 */
function createSystemDir(systemDir, packs) {
  fs.mkdirSync(systemDir, { recursive: true });
  for (const entry of fs.readdirSync(SRC, { withFileTypes: true })) {
    const source = path.join(SRC, entry.name);
    const target = path.join(systemDir, entry.name);
    if (source === PACKS) continue;
    // A junction needs no admin rights on Windows.
    if (entry.isDirectory()) fs.symlinkSync(source, target, "junction");
    else fs.copyFileSync(source, target);
  }
  for (const name of packs) {
    fs.cpSync(path.join(PACKS, name), path.join(systemDir, "packs", name), { recursive: true });
  }
}

/**
 * @param {number} count
 * @returns {Promise<number[]>}  Ports nothing listens on
 */
async function findFreePorts(count) {
  const ports = [];
  for (let port = FIRST_PORT; ports.length < count; port++) {
    const free = await new Promise((resolve) => {
      const server = net.createServer();
      server.once("error", () => resolve(false));
      server.listen(port, () => server.close(() => resolve(true)));
    });
    if (free) ports.push(port);
  }
  return ports;
}

/**
 * Run `playwright test` and read its JSON report.
 * @param {string} name      Base name of the log and report in test-results/
 * @param {string[]} args
 * @param {Record<string, string>} [env]
 * @returns {Promise<{code: number|null, report?: object}>}
 */
async function runPlaywright(name, args, env = {}) {
  const reportFile = path.join(RESULTS_DIR, `${name}.json`);
  const log = fs.openSync(path.join(RESULTS_DIR, `${name}.log`), "w");
  const code = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [PLAYWRIGHT_CLI, "test", "-c", "e2e", ...args], {
      cwd: ROOT,
      env: { ...process.env, ...env, PLAYWRIGHT_JSON_OUTPUT_FILE: reportFile },
      stdio: ["ignore", log, log],
    });
    child.once("error", reject);
    child.once("close", resolve);
  }).finally(() => fs.closeSync(log));
  const report = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, "utf8")) : undefined;
  return { code, report };
}

/**
 * @param {object} stats  `stats` of a Playwright JSON report
 * @returns {number}  Number of tests that ran
 */
const countRun = (stats) => stats.expected + stats.unexpected + stats.flaky;

/**
 * All tests of a Playwright JSON report, with their location and full title.
 * @param {object} suite
 * @param {string[]} [titles]
 * @returns {{title: string, test: object}[]}
 */
function collectTests(suite, titles = []) {
  const specs = (suite.specs ?? []).flatMap((spec) =>
    spec.tests.map((test) => ({
      title: `${spec.file}:${spec.line} › ${[...titles, spec.title].join(" › ")}`,
      test,
    })),
  );
  // The outermost suite is the file, which the location already names.
  const nested = (suite.suites ?? []).flatMap((child) =>
    collectTests(child, child.title === child.file ? titles : [...titles, child.title]),
  );
  return [...specs, ...nested];
}

/**
 * An indented, shortened error message.
 * @param {{message?: string, value?: string}} error
 * @returns {string}
 */
function formatError(error) {
  const lines = stripVTControlCharacters(error.message ?? error.value ?? "Unknown error")
    .split("\n")
    .filter((line) => line.trim());
  if (lines.length > MAX_ERROR_LINES) lines.splice(MAX_ERROR_LINES, Infinity, "…");
  return lines.map((line) => `    ${line}`).join("\n");
}

/**
 * Print the summary of a run.
 * @param {ShardResult[]} results
 * @param {number} listed   Number of tests in the suite
 * @param {number} started  Start time in ms
 * @returns {boolean}  True if every shard passed and together they covered the suite
 */
function summarize(results, listed, started) {
  const totals = { expected: 0, unexpected: 0, flaky: 0, skipped: 0 };
  const problems = [];

  for (const { index, code, report } of results) {
    const log = `see test-results/shard-${index}.log`;
    if (!report) {
      problems.push(`Shard ${index} wrote no report (exit code ${code}), ${log}`);
      continue;
    }
    for (const key of Object.keys(totals)) totals[key] += report.stats[key];
    for (const { title, test } of collectTests(report)) {
      if (test.status !== "unexpected") continue;
      const errors = test.results.at(-1)?.errors ?? [];
      problems.push([`FAILED ${title} (shard ${index})`, ...errors.map(formatError)].join("\n"));
    }
    for (const error of report.errors) problems.push(`Shard ${index} error, ${log}\n${formatError(error)}`);
    if (!countRun(report.stats)) problems.push(`Shard ${index} ran no tests, ${log}`);
    else if (code !== 0 && !report.stats.unexpected && !report.errors.length) {
      problems.push(`Shard ${index} failed with exit code ${code}, ${log}`);
    }
  }

  const reported = countRun(totals) + totals.skipped;
  if (reported !== listed) problems.push(`The suite has ${listed} tests, but the shards reported ${reported}.`);

  const minutes = ((Date.now() - started) / 60_000).toFixed(1);
  if (problems.length) console.log(`\n${problems.join("\n\n")}`);
  console.log(
    `\n${problems.length ? "FAILED" : "PASSED"}: ${totals.expected} passed, ${totals.unexpected} failed, ` +
      `${totals.flaky} flaky, ${totals.skipped} skipped, ${listed} in total (${results.length} shards, ${minutes} min)`,
  );
  if (totals.unexpected) console.log("Traces and screenshots of failed tests: test-results/shard-<n>/");
  return !problems.length;
}

/**
 * @returns {Promise<boolean>}  True if the whole suite passed
 */
async function main() {
  const count = Number(process.argv[2] ?? DEFAULT_SHARDS);
  if (!Number.isInteger(count) || count < 1 || process.argv.length > 3) {
    throw new UsageError("Usage: node scripts/e2e-parallel.mjs [shards]");
  }

  const started = Date.now();
  claimShardsDir();
  try {
    const packs = await checkPacks();
    fs.rmSync(RESULTS_DIR, { recursive: true, force: true });
    fs.mkdirSync(RESULTS_DIR, { recursive: true });

    const list = await runPlaywright("list", ["--list", "--reporter=json"]);
    if (list.code !== 0 || !list.report) {
      const errors = (list.report?.errors ?? []).map(formatError).join("\n");
      throw new UsageError(`Playwright could not list the tests, see test-results/list.log\n${errors}`);
    }
    const listed = collectTests(list.report).length;

    const shards = (await findFreePorts(count)).map((port, i) => {
      const dir = path.join(SHARDS_DIR, String(i + 1));
      createSystemDir(path.join(dir, "system"), packs);
      return { index: i + 1, port, dir };
    });
    console.log(`Running ${listed} tests in ${count} shards. Progress: test-results/shard-<n>.log`);

    // Ctrl+C reaches the shards too. Wait for them to stop their servers, then clean up.
    process.on("SIGINT", () => {});

    const results = await Promise.all(
      shards.map(async ({ index, port, dir }) => {
        const result = await runPlaywright(
          `shard-${index}`,
          [`--shard=${index}/${count}`, "--reporter=list,json", `--output=${path.join(RESULTS_DIR, `shard-${index}`)}`],
          {
            FOUNDRY_PORT: String(port),
            FOUNDRY_TEST_DATA_PATH: path.join(dir, "data"),
            FOUNDRY_TEST_SYSTEM_PATH: path.join(dir, "system"),
          },
        );
        console.log(`Shard ${index} finished with exit code ${result.code}`);
        return { index, ...result };
      }),
    );
    return summarize(results, listed, started);
  } finally {
    try {
      removeTree(SHARDS_DIR);
    } catch (error) {
      // The next run clears it. Don't let this hide the test results.
      console.warn(`Could not delete ${SHARDS_DIR}: ${error.message}`);
    }
  }
}

try {
  process.exitCode = (await main()) ? 0 : 1;
} catch (error) {
  console.error(error instanceof UsageError ? error.message : error);
  process.exitCode = 1;
}
