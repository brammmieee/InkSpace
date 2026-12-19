// Keep project data on the host. A disconnected app must never imply edits saved.
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          `<!doctype html><meta name="viewport" content="width=device-width">
    <title>InkSpace · Offline</title>
    <body style="background:#211d2e;color:white;font:16px system-ui;padding:10vw">
    <h1>InkSpace</h1><p>Can't reach your computer. Check your private network and make sure sharing is on.</p>
    <a style="color:#ceafff" href="/">Reconnect</a>`,
          { headers: { "Content-Type": "text/html; charset=utf-8" } },
        ),
    ),
  );
});
