// Runs every suite in tests/ (files directly in this folder), two at a time.
// Prints one line per suite and a final "N/<total> pass". Exits 1 on any failure.
// Usage: node tests/run-all.js
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const CONCURRENCY = 2;
const TIMEOUT_MS = 10 * 60 * 1000;
// The relay gate plays 90-day runs (M6.5 ticket 10): minutes allowed per suite.
const LONG_MINUTES = { "freight-gate.js": 25, "freight-gate-taught.js": 20, "relay-gate.js": 30, "relay-gate-maps.js": 45, "relay-gate-taught.js": 20 };
// Known slow suites go first so the two lanes finish at about the same time.
const SLOW_FIRST = ["relay-gate-maps.js", "relay-gate.js", "m01.js", "frontier-ambition.js", "m3a6.js"];

const dir = __dirname;
const root = path.join(dir, "..");
const suites = fs.readdirSync(dir)
  .filter((f) => f.endsWith(".js") && f !== "run-all.js" && f !== "helpers.js")
  .sort((a, b) => {
    const ia = SLOW_FIRST.indexOf(a), ib = SLOW_FIRST.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    return a.localeCompare(b);
  });

let next = 0, active = 0, passed = 0;
const failures = [];

function runOne(name) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [path.join("tests", name)], { cwd: root });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    const timer = setTimeout(() => { out += "\nTIMEOUT"; child.kill("SIGKILL"); }, LONG_MINUTES[name] ? LONG_MINUTES[name] * 60 * 1000 : TIMEOUT_MS);
    child.on("close", (code) => {
      clearTimeout(timer);
      const secs = ((Date.now() - started) / 1000).toFixed(1);
      const ok = code === 0;
      if (ok) passed++;
      else failures.push({ name, out });
      console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(28)} ${secs}s`);
      resolve();
    });
  });
}

function pump(done) {
  while (active < CONCURRENCY && next < suites.length) {
    const name = suites[next++];
    active++;
    runOne(name).then(() => { active--; pump(done); });
  }
  if (active === 0 && next >= suites.length) done();
}

pump(() => {
  for (const f of failures) {
    console.log(`\n--- ${f.name} (last 25 lines) ---`);
    console.log(f.out.trim().split("\n").slice(-25).join("\n"));
  }
  console.log(`\n${passed}/${suites.length} pass`);
  process.exit(failures.length ? 1 : 0);
});
