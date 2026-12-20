# InkSpace reference

[Quick start and video](https://brammmieee.github.io/InkSpace/)

## Run from source

Use Node 22.12+ on Linux. Pick a project directory outside the source checkout. Keep one server per directory.

```sh
npm ci
npm run build
export MARKUP_DIR="$HOME/Documents/Review"
export MARKUP_NAME="My project"
npm run import -- "Revision A" /path/to/assembly.glb
npm start
```

Open `http://127.0.0.1:4317/`. `PORT` overrides 4317. The browser can also import a self-contained, uncompressed GLB as a new revision. For optional labels and grouping, pass a JSON file as a third import argument. Its keys are mesh node names, and values look like `{"name":"Wheel","group":["Chassis"],"layer":"Hardware","hidden":false}`. Use unique, stable mesh names. Models with multiple layers have a Layers grouping option in the outliner. Model coordinates use glTF metres, Y up. Use consistent origins and scales for camera comparison.

## Start a fresh project

On the workstation, choose **Project → New project**. Enter an optional name and press Enter or **Create & open**. InkSpace creates a unique folder under `~/InkSpace` (override with `INKSPACE_PROJECTS`), links an empty OpenCode session in its `workspace/` folder and opens a blank canvas. Sketches, revisions and builds live separately in `canvas/`. No prompt is sent. The project selector beside **New project** brings you back to earlier work.

**Project → Blank canvas** adds a canvas to your current project and keeps its session. **OpenCode** lets you change sessions without changing the canvas. You can draw, import and save an image while disconnected.

On a paired phone, first enable **Projects** for its matching code on the computer under **Settings → Devices** in the original project. Then use **Project → New project** on the phone. This creates a folder and session on the computer. The phone can reopen projects it created during this pairing. Build and Chat require their own approvals and apply to the new projects’ original sessions. After pairing again, previous projects remain available on the computer.

Each new project has a local URL `/p/<folder>/` and a dedicated loopback MCP endpoint `/p/<folder>/mcp`. A globally configured `/mcp` stays on the original project. OpenCode's usual permissions and global instructions still apply.

## Build from the canvas

Install OpenCode v2, configure its model, and give the agent access to Sculta (`npm install -g sculta-3d@0.4.7`), Blender or SolidCraft. Run `inkspace --dir "$HOME/Documents/Review"` and open `http://127.0.0.1:4317/`. The agent needs access to the project folder. Build works without an MCP registration.

1. Start a sketch or import a GLB. On the workstation, open **OpenCode** and choose **Connect OpenCode**. Pick a conversation by title and ID suffix, or choose **New dedicated session**. Select the modeling tool in the same section.
2. Draw and optionally press **Enter** to label marks. Tap the lightning bolt at bottom left to open **Build**. Add an optional instruction and press **Ctrl + Enter** (Mac: **⌘ + Enter**) or tap **Build**. The shortcut also works with the dialog closed and sends any draft instruction. Closing the message box keeps the draft without sending. Reopen the lightning bolt to check progress or accept or reject a result.
3. If OpenCode requests permission, respond in that session. **Stop** interrupts the linked session. The adapter checks for a busy session before sending. Avoid using that conversation for other work during a build.
4. The completed GLB opens automatically if you're still on the unchanged source sketch. Otherwise use **Preview**. **View original** returns to the source sketch. **Accept** activates the new sketch; **Reject** returns to the original. Both revisions remain in History.

The session picker lists recent top-level conversations in the exact workspace. By default this is the InkSpace data folder. Set `INKSPACE_WORKSPACE` to your coding project’s absolute path before starting InkSpace to reuse its conversations. Set `INKSPACE_OPENCODE` if the `opencode` executable isn't on the server's PATH. The link lives in `~/.inkspace/sessions/` per project, workspace and adapter. Switching tabs in OpenCode never redirects a build. To change the linked session, click its name in **OpenCode**.

**Phone:** pair over HTTPS. Tap the lightning bolt to see the device code. On the workstation link a session, open **Settings → Devices → Build access** and tick **Build** for the matching code. The phone can now send instructions and manage builds with the linked session's tool permissions. Also tick **Sessions** to let that phone list and use other conversations in this workspace. Tap the session name in **OpenCode** on the phone to switch. This choice applies to that browser, including tabs sharing its cookie. The desktop selection stays unchanged. One build runs at a time across the project. Untick to revoke future actions. This does not cancel a running build. Changing the desktop session, stopping sharing, expiry or restarting the server clears access.

### OpenCode chat

Chat renders CommonMark and GitHub-flavored Markdown in both prompts and replies, including tables, task lists, fenced code, links, strikethrough and footnotes. Use `$…$` for inline math and `$$` on separate lines for display equations. Swipe sideways within wide code blocks, tables and equations. Chat sanitizes embedded HTML. Images served by InkSpace display inline; external images appear as links so opening a conversation stays local.

Tap **Chat** in the top-right menu. Scroll to the top or tap **Load older messages** to read earlier OpenCode messages. The drawer refreshes every five seconds while open. It omits tools, attachments and reasoning. **Send now** (Ctrl/⌘ + Enter in the chat box) can steer work in progress. **Queue** waits until the current task finishes. Both send text directly to the displayed session with its existing tool permissions. Use the bottom-left lightning bolt to send a sketch snapshot and get a GLB preview.

On the workstation, enable **Build** and **Chat** for the matching phone in **Settings → Devices**. Chat exposes conversation text. If you also grant **Sessions**, the phone can read and prompt other selectable sessions in the workspace.

### Moving assemblies

Select one URDF and all its STL visual meshes together in **Import**. Use unique filenames, metres and a tree of fixed, revolute, continuous or prismatic joints. Bounded limits must include the zero pose. InkSpace converts the selected geometry and motion to a GLB revision. Keep the original CAD and URDF for physical properties, materials, collision geometry and simulation. The optional Python 3 helper `bin/urdf-to-glb.py assembly.urdf model.glb` handles adjacent binary STL files for agent builds.

For coordinated linkages, export named glTF animation clips from Blender or another tool. For a single joint on a custom GLB, put `{"inkSpaceJoint":{"name":"Fold","type":"hinge","axis":[0,0,1],"min":0,"max":90}}` in the moving node's `extras`. Group rigid parts under it. The pivot is the node origin; the axis is in parent coordinates. A hinge uses degrees and a slider uses millimetres relative to rest.

Open **Camera → Preview motion** from the top-right menu, select a clip or joint, then play or drag the slider. Orbit and zoom while inspecting. Close to restore the original pose and resume sketching. Preview shows one motion at a time and does not solve constraints or test collisions.

**Privacy and recovery:** each build stores `builds/<id>/sketch.json` with the displayed sketch, notes and paths to JPEGs and the current GLB. The agent can share these with its provider. Keep the project private. Build status is in memory; after a server restart, a completed `model.glb` can be imported manually. If a build fails, check the linked session for permissions or export errors. The OpenCode adapter uses the experimental v2 session wait API.

## Other agents

For chat-driven review, connect your MCP client to `http://127.0.0.1:4317/mcp` or let it launch `inkspace --stdio` instead of running a separate server. Ask it to read the sketch and export a GLB, then import that file. MCP alone does not choose or prompt a conversation.

For one-click Build, set `INKSPACE_ADAPTER` on the workstation to the absolute path of a **trusted** `.mjs` module. It runs with the server's privileges. See [the OpenCode adapter](server/opencode.js). Export `createAdapter(workspace)` returning:

- `name` and async `list()` returning `[{id, title}]` for that workspace.
- Async `connect(id, title)` returning `{id, title}`. Reserve `"new"` for creating a session. Validate membership before connecting or dispatching.
- Async `build(id, {folder, text, output})` dispatching `text` to that session, returning `{done, stop}`. `done` is a promise that resolves after the agent finishes writing the self-contained GLB at `output`. `stop` is an optional async cancellation function. Keep credentials inside the adapter.

## Review

Right-click on the canvas, press Y, or tap the current tool at bottom left for the drawing palette. Pick a color and a width (2, 4, 8 or 12 px), then tap a tool or the checkmark to resume. **Review → Proposals** shows the agent’s suggested marks.

On desktop, drag the left edge of the drawers to resize them. Double-click the grip to reset, or focus it and use the arrow keys to resize and Enter to reset. InkSpace remembers separate widths for Chat and the other drawers. Resizing leaves the canvas size and camera unchanged.

Select parts with Q and click in the viewport or outliner. Shift-click toggles individual parts in the selection. H hides the selection, Shift+H isolates it and Alt+H reveals all parts.
Visibility changes and drawing edits share undo (Ctrl+Z) and redo (Ctrl+Shift+Z) in the current session. Undoing a hide also restores the selection.

For a right-handed pen, keep your left hand over QWERTY. Q selects, W draws on surfaces, A draws in 3D, S draws on the current view, E erases and T measures. Hold Space before touching the pen down to orbit, Shift+Space to pan, or Ctrl+Space to zoom. A pen eraser tip reported as pointer button 5 temporarily erases. Z/X undo/redo; V toggles the menu buttons. The number row 1/2/3 gives front/right/top (Shift reverses), 4 toggles projection, C frames all and B resets. Shift+F looks straight at a drawing plane.

* Middle drag orbits, Shift-middle pans and Ctrl-middle or the wheel zooms. Numpad 1/3/7 give front/right/top; Ctrl reverses. Numpad 5 switches projection, Home frames visible parts, numpad decimal frames a selection.
* Select a pencil or hold D to draw with the last one. Surface follows visible geometry. View draws over a saved camera angle. Click a stroke in Sketch to recall its camera and visibility.
* Press E to toggle the stroke eraser. Click or drag over visible marks and measurements. Esc cancels a drag; Ctrl+Z restores the entire pass. Agent proposals have their own dismissal controls.
* Press N to toggle the menu buttons. Press P and draw anywhere: the first stroke sets a camera-facing plane through the part you touch, or through the orbit target if you start on the background. Shift-click to move the plane through a part. Alt-click to align it to a face. Choose XY, XZ, YZ or three model points for another orientation, then adjust the signed offset in millimetres. Look at plane rotates the view perpendicular to the grid. F releases it.
* With a model loaded and no plane set, press F and tap a face to draw on its plane. If a plane is already set, F releases it; press F again to pick another face. Esc cancels placement.
* Each plane stroke saves a JPEG from the angle you drew it at. Build includes the path to that image. MCP clients can request it with `view_stroke`.
* New Surface strokes also save a square close-up of the mark on the touched parts. It faces the surface directly, or uses the drawing direction for sharp corners. Build includes `detailImage` when available. `view_stroke` returns the original first, then the close-up. Older strokes keep their original image.
* Hold Ctrl at the end to interpolate depth to a second part; the cyan ring previews the endpoint. Tab and drag reshape a plane stroke. G and R grab or rotate locally around the nearest sample of the selected plane stroke. Enter confirms, Esc cancels. Anchored points stay put.
* Measure between two surface points. The label is the straight-line distance in mm. This is a mesh review tool; confirm engineering dimensions in CAD.
* New sketch keeps the old one in History. Switching sketches and revisions preserves the camera. Drawing and Set active change MCP context; browsing does not. Use History to choose a specific comparison target.
* Sketches and captured JPEG views are saved under `MARKUP_DIR` (default `./data`). Keep this directory private. Screenshots are historical: they may show strokes subsequently removed. Deleted marks can leave image files in the folder. Reload before editing the same sketch from a different tab; conflicting saves are rejected. Avoid editing the same directory on multiple computers.

## OpenCode

Merge the following entry into `mcp.servers` in the OpenCode config:

```json
{"InkSpace":{"type":"remote","url":"http://127.0.0.1:4317/mcp","protocol":"legacy","oauth":false}}
```

`open_viewer` uses `xdg-open` in the server's desktop session. `read_sketch` summarizes all current strokes, including hidden ones. `view_stroke` supplies the annotated image and optional geometry. `list_sketches` gives revision and sketch IDs. `propose` adds an independently dismissible line or highlight. MCP coordinates are Z-up millimetres `[x,-z,y] × 1000` from glTF, except View marks which use normalized top-left screen coordinates. No agent runs on save. Calling an MCP tool from an AI session can share the requested data with that session's model provider.

The workstation service and MCP bind only to loopback, check Host and Origin, and assume a trusted local machine. Do not expose them through a proxy. All sessions using this endpoint share one project's active sketch.

## Installed app and connected devices

Tap a top-right menu icon to open its drawer. Choosing another icon switches drawers. Tap outside the drawer, its heading, or the same icon to close it. On phones, **Review**, **Outliner** and **Chat** fill the space beside the menu and above the drawing toolbar. Press **V** to hide or show the menu buttons.

**Camera → Compare** is available with two or more model revisions. Choose the reference on the left. The current model stays on the right. Drag the divider to reveal either model, orbit or zoom both together, and close to resume sketching. The models share world coordinates, so comparisons work best with matching scale and origin.

**Camera → Save image** downloads a JPEG with annotations. With a model loaded, **Save animation** lets you choose a motion or a 360° orbit, preview it, then **Download animation**. Keep the tab visible while recording. The video format depends on browser support (WebM or MP4).

The gear opens **Settings**. **Appearance** controls the theme and full screen. Under **InkSpace**, view keyboard shortcuts or open **Devices** in the original project to see browser and standalone PWA sessions. Each open window counts separately. Choose **Install InkSpace** or use your browser's Install app menu. The laptop must be reachable to load and save projects.

The installed app loads the UI from your computer on launch. It checks for changes when you return to it and once a minute while open. A dot on the Settings gear indicates an update. Choose **Settings → Reload to update** when ready, or open **Updates & reload** to check manually. **Reload InkSpace** also refreshes the current sketch when the UI is up to date. A reload requires a connection to the computer. You don't need to reinstall after a UI change.

On Android, choose **Install** to launch without Chrome's controls. **Create shortcut** opens a browser tab. If Chrome disables installation, check the connection status in a regular tab and choose **Settings → Devices → Install InkSpace** for diagnostics. Never bypass a certificate warning. Choose **Settings → Full screen** to hide the browser bars and **Settings → Exit full screen** to restore them.

## Private network pairing

On a trusted private /24 network, reserve the workstation's address. Run `python3 wifi-cert.py <IPv4> <empty-private-directory> Markup-WiFi.crt` with Python cryptography installed. Set `MARKUP_WIFI_IP` and `MARKUP_TLS_DIR` to that address and directory and restart the service. Only transfer the public `.crt` through a trusted channel. The CA signing key is discarded; the workstation TLS key stays private. Regenerate and replace the trusted certificate if the address changes or after one year.

For a second private interface, generate its own certificate for that address in another empty directory. Set `MARKUP_EXTRA_IP` and `MARKUP_EXTRA_TLS_DIR` outside the repository. Pairing starts one IPv4 listener on demand. Only configured private or shared-space destinations with an active interface and a prefix of /16 or narrower accept TLS from their own subnet. Use trusted networks, restrict inbound traffic with your firewall and never forward this port. MCP and pairing controls stay on loopback.

On Samsung, download the matching `.crt` and search Settings for **Install from device storage → CA certificate**. Verify the source before trusting it. On the computer open **V → Settings → Devices → Pair device**. Scan the QR with the phone's camera and open in Chrome. If needed, switch the address below the QR before scanning. All addresses share one single-use code, valid for two minutes. Pairing grants full viewer access, including edits and imports. Sessions last up to 30 days. **Stop sharing** or a service restart disconnects every paired device and revokes access. Remove the certificate from trusted user credentials when no longer needed.

Use the S Pen for the active tool. Drag one finger to orbit and two to pan or pinch to zoom. Tap the hand to toggle finger drawing. Tap the current tool for the palette. Hold A or P, long-press the 3D plane button, or right-click it to open plane presets at the pen. Tap a face or three points on the model when prompted.

Select **3D plane** in the drawing palette to expand it in place. The wand sets depth automatically at your first point. The cube picks a face, and the triangle uses three points. Choose XY, XZ or YZ for an axis plane. The camera icon aligns the plane to the current view, while the scan icon turns the camera perpendicular to the plane. The curved arrow resets the offset to zero.

Scroll over the millimetre value or swipe it right/up to increase the offset, left/down to decrease it. Hold Shift for fine adjustments or tap the value to enter an exact distance. The control stays above the drawing tools when the palette is closed. Orbit, pan and zoom on the canvas while the plane menu is open.

In **Review → Sketch**, click a mark with a grid icon to resume drawing on its original plane. This restores the camera, anchor, orientation and signed offset. For older marks, InkSpace estimates the plane from the points, falling back to a camera-facing plane for straight strokes. A hint identifies estimates.

Tap **A** to reset the plane, then tap the model to set depth without drawing or drag to start a stroke immediately. Hold **F** and drag the pen up or down to slide the plane (0.5 mm per pixel). Lift the pen to keep the offset or press Esc during the drag to cancel. A tap of F alone releases the plane. Hold A to open presets without resetting.

## Annotations

Draw one or more marks, then press **Enter** or tap the mark count in the dock. Type a note and press **Enter** again. **Esc** cancels the text entry and keeps the marks pending. Unlabelled marks in older sketches also start as pending. The brush advances through twelve colors; you can always choose a color manually.

In **Review → Sketch**, select a note to highlight its marks and recall the latest view. Double-click the text or choose Edit to revise it. Add attaches new marks until you press Enter or Done. Expand a note to move individual marks between notes or back to Pending. The hash button shows numbered markers. Visibility and Solo affect your current view; Resolve hides the group and saves its status. Reopen brings it back. Delete removes a selected note and its marks. Clear removes all notes and pending marks after confirmation. Use Z/X for undo/redo during this session.

When you explicitly request review, `read_sketch` includes open and resolved annotations, their stroke IDs and parts, plus all pending strokes. `propose` accepts an optional `annotation` UUID. Agent suggestions remain separate, even after clearing marks.

## Code and configuration

- `config/drawing.js` defines brush defaults, palette choices, input timing, pixel tolerances and validation limits. `config/shortcuts.js` feeds the keyboard handlers, badges and help.
- `config/scene.js` controls the camera, lighting, grid, ink and image export. `shared/units.js` converts glTF metres to CAD millimetres and back.
- `config/server.js` reads workstation settings, including `PORT` and `MARKUP_HTTPS_PORT`. `config/sharing.js` contains public pairing labels and expiry. `server.js` keeps MCP and pairing controls on loopback; `server/viewer.js` contains the routes shared with paired devices.
- `src/App.jsx` manages project navigation and live updates. `src/Workspace.jsx` connects the active sketch to `src/viewport.js`. See `src/hooks/` for history and palette gestures, `src/scene/` for model loading, input, planes and ink, and `src/ui/` for controls.
- `src/styles/theme.css` defines shared colors and popup sizing. `src/styles/index.css` loads base controls, feature styles and responsive overrides in cascade order.

## Check

Run `npm run check` for lint, unit tests and the production build.

`npm test` covers geometry and local state. `CHROME=/path/to/chrome node smoke.js /path/to/fixture.glb` runs an isolated browser and MCP test on port 14317. Its fixed screen coordinates require geometry around the center of the viewport.
