// Starts a browser test's Chrome, for every drive_*.js. It ends when its driver ends, however the driver ends: Chrome
// exits by itself once the debugging pipe closes, also after a SIGKILL, which no code here outlives. Its temporary
// files go in the profile, which the test removes (test_looks.chrome_profile).
// Usage: const browser = require("./browser_start")(<browser>, <empty profile folder>, ...more flags);
const {spawn} = require("child_process");
module.exports = (path, profile, ...flags) => spawn(path,
  ["--headless", "--no-sandbox", "--disable-gpu", "--no-first-run", "--password-store=basic", ...flags,
   "--remote-debugging-port=0", "--remote-debugging-pipe", `--user-data-dir=${profile}`, "about:blank"],
  {stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"], env: {...process.env, TMPDIR: profile}});
