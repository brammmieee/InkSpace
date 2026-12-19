export const clientId = crypto.randomUUID();
export const standalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  navigator.standalone === true;
let installPrompt;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
});
const registration = navigator.serviceWorker
  ?.register("/sw.js", { updateViaCache: "none" })
  .catch((error) => {
    console.warn("InkSpace service worker:", error);
    return null;
  });

export async function installCheck() {
  if (!window.isSecureContext)
    return "Chrome does not consider this connection secure. Check the pairing certificate.";
  if (!navigator.serviceWorker)
    return "Service workers are unavailable. Open the link in a regular Chrome tab.";
  if (!(await registration))
    return "Chrome could not register InkSpace’s service worker. Check that the site connection is secure and the correct pairing certificate is trusted.";
  try {
    const response = await fetch(
      document.querySelector('link[rel="manifest"]').href,
      {
        cache: "no-store",
      },
    );
    if (!response.ok)
      return `Manifest unavailable (${response.status}). Pair again.`;
    const manifest = await response.json();
    if (manifest.display !== "standalone" || !manifest.icons?.length)
      return "The installed app configuration is incomplete. Reload InkSpace.";
    await Promise.all(
      manifest.icons.map(async ({ src }) => {
        const icon = new Image();
        icon.src = src;
        await icon.decode();
      }),
    );
  } catch {
    return "Chrome couldn’t load the app manifest or icons. Reconnect and reload InkSpace.";
  }
  return "Manifest, icons and service worker loaded. Chrome hasn’t offered installation. Use a regular Chrome tab and check the site’s connection status. Full screen is available from Settings.";
}

export async function installApp() {
  if (!installPrompt) return false;
  const prompt = installPrompt;
  installPrompt = null;
  await prompt.prompt();
  return true;
}
