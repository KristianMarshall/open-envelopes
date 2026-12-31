// Takes the phone pictures for the Google Play page from the public demo's
// build, into store-app/store/ (docs/ops/google-play.md). From tests/:
//   (cd ../eb-frontend && VITE_DEMO=1 npx vite build --outDir /tmp/demo-dist --emptyOutDir)
//   node scripts/store-pictures.js /tmp/demo-dist
// Left out of the pictures, since a budget of your own doesn't show them: the
// demo's chip, and the watermark of a build without the MUI X licence key. (And
// the tips a press leaves open.) CHROMIUM names another browser than Playwright's.
const { chromium } = require("playwright");
const { execFileSync, spawn } = require("node:child_process");
const path = require("node:path");

const PORT = 13900;
const OUT = path.join(__dirname, "../../store-app/store");
const TODAY = new Date("2026-12-18T10:30:00-05:00");
const HIDDEN = `
  div[style*="pointer-events: none"][style*="z-index: 100000"], [data-tour="sample-banner"], .MuiTooltip-popper { display: none !important; }
`;

const PICTURES = [
  { name: "1-dashboard", url: "/" },
  { name: "2-transactions", url: "/transactions" },
  { name: "3-got-paid", url: "/envelope-transfer", press: "Got Paid" },
  { name: "4-spending", url: "/reports/spending" },
  { name: "5-bills", url: "/bills" },
  { name: "6-net-worth", url: "/networth" },
];

async function takePictures() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  // 1080 × 2340, a usual phone; Play wants the long side at most 2.3 times the short one
  const context = await browser.newContext({
    viewport: { width: 432, height: 936 },
    deviceScaleFactor: 2.5,
    isMobile: true,
    hasTouch: true,
    timezoneId: "America/Toronto",
    locale: "en-CA",
    reducedMotion: "reduce",
  });
  // The look around starts by itself once per browser
  await context.addInitScript(() => localStorage.setItem("demoShown", "1"));
  for (const { name, url, press } of PICTURES) {
    const page = await context.newPage();
    await page.clock.setFixedTime(TODAY);
    await page.goto(`http://localhost:${PORT}${url}`);
    await page.addStyleTag({ content: HIDDEN });
    await page.getByRole("main").waitFor();
    // The accounts folded away, so the page's own part shows
    const accounts = page.getByRole("button", { name: "Collapse accounts" });
    if (await accounts.count()) await accounts.click();
    if (press) await page.getByRole("button", { name: press }).click();
    await page.waitForTimeout(2500); // charts draw themselves in
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
    await page.close();
  }
  await browser.close();
}

async function main() {
  const dist = process.argv[2];
  if (!dist) throw new Error("Give the demo's build folder");
  const server = spawn("npx", ["vite", "preview", "--outDir", path.resolve(dist), "--port", PORT, "--strictPort"], {
    cwd: path.join(__dirname, "../../eb-frontend"),
    env: { ...process.env, VITE_DEMO: "1" },
    detached: true,
    stdio: "ignore",
  });
  try {
    execFileSync("curl", ["-sf", "--retry", "20", "--retry-connrefused", "--retry-delay", "1", "-o", "/dev/null", `http://localhost:${PORT}/`]);
    await takePictures();
  } finally {
    process.kill(-server.pid);
  }
}

main();
