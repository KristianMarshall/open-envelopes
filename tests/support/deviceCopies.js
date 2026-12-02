// Fake backup copies in the browser's private file storage
// (eb-frontend/src/Backups/deviceCopies.js), for the "Can't reach the server"
// screen's tests: the screen reads only this storage. The page must be on the
// app's origin first; each test's browser context starts with an empty storage. The bytes are made up; the screen never opens them.

/**
 * @param {import("@playwright/test").Page} page
 * @param {{ currentInstallID: string | null, installs: Record<string, string[]> }} copies
 *   backup names per install ID
 */
async function putDeviceCopies(page, { currentInstallID, installs }) {
  await page.evaluate(async ({ currentInstallID, installs }) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("backups", { create: true });
    const write = async (folder, name, text) => {
      const writable = await (await folder.getFileHandle(name, { create: true })).createWritable();
      await writable.write(text);
      await writable.close();
    };
    for (const [installID, names] of Object.entries(installs)) {
      const folder = await root.getDirectoryHandle(installID, { create: true });
      for (const name of names) await write(folder, `${name}.enc`, `EBBACKUP1 ${name}`);
    }
    await write(root, "device.json", JSON.stringify({ deviceID: "test-device", keys: {}, currentInstallID }));
  }, { currentInstallID, installs });
}

module.exports = { putDeviceCopies };
