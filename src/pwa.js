export const clientId = crypto.randomUUID();
export const standalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  navigator.standalone === true;
let installPrompt;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
});
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(console.warn);

export async function installApp() {
  if (!installPrompt) return false;
  const prompt = installPrompt;
  installPrompt = null;
  await prompt.prompt();
  return true;
}
