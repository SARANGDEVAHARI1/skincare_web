const { spawn } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const path = require("node:path");

const pythonPath = "C:\\Users\\saran\\.cache\\codex-runtimes\\codex-primary-runtime\\dependencies\\python\\python.exe";
const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "screenshots");
mkdirSync(outDir, { recursive: true });

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForServer(url) {
  for (let i = 0; i < 35; i += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      await wait(250);
    }
  }
  throw new Error(`Server did not respond at ${url}`);
}

async function isServerRunning(url) {
  try {
    const response = await fetch(url);
    return response.ok;
  } catch {
    return false;
  }
}

(async () => {
  const alreadyRunning = await isServerRunning("http://127.0.0.1:8000/");
  const server = alreadyRunning ? null : spawn(pythonPath, ["app.py"], { cwd: root, stdio: "inherit" });
  try {
    await waitForServer("http://127.0.0.1:8000/");

    for (const target of [
      { name: "desktop", width: 1440, height: 1100 },
      { name: "mobile", width: 390, height: 1100 }
    ]) {
      const profile = path.join(root, `tmp-chrome-${target.name}`);
      mkdirSync(profile, { recursive: true });
      await new Promise((resolve, reject) => {
        const chrome = spawn(chromePath, [
          "--headless=new",
          "--disable-gpu",
          "--disable-software-rasterizer",
          "--no-first-run",
          `--user-data-dir=${profile}`,
          `--screenshot=${path.join(outDir, `${target.name}.png`)}`,
          `--window-size=${target.width},${target.height}`,
          "http://127.0.0.1:8000/"
        ], { stdio: "inherit" });
        chrome.on("exit", code => code === 0 ? resolve() : reject(new Error(`Chrome exited with ${code}`)));
        chrome.on("error", reject);
      });
    }

    console.log("Visual check passed. Screenshots saved in screenshots/.");
  } finally {
    if (server) server.kill();
  }
})().catch(error => {
  console.error(error);
  process.exit(1);
});
