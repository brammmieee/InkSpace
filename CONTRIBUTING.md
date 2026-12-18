# Contributing to InkSpace

Small fixes and documentation improvements can go straight to a pull request against `main`. For a new feature, dependency or change to the agent interface, [open an issue](https://github.com/brammmieee/InkSpace/issues/new) first so we can agree on the approach.

Keep each PR focused. Give it a title that describes the change, such as “Keep the drawing plane aligned after rotation”. That title becomes the squash commit. Explain the problem and how you checked the fix.

## Run locally

Use Node.js 22.12+ and a disposable project directory. From a fresh checkout:

```sh
npm ci
npm run check
node bin/inkspace.js --dir "$(mktemp -d)" --port 14318
```

Open [the test workspace](http://127.0.0.1:14318/). Rebuild with `npm run build` after frontend changes. Use a separate checkout if your regular InkSpace service serves files from `dist/`.

## What to check

- **Drawing or UI:** include reproduction steps, browser and input device. A short clip helps for camera or pen behavior. Try a narrow viewport too.
- **Storage or MCP:** add a regression test with disposable data. Verify that old sketches still load. See the [browser and MCP smoke test](GUIDE.md#check).
- **Build adapters:** test session selection, failure and cancellation with a fixture. CI should work without an AI account. Keep agent-specific code behind the [adapter interface](GUIDE.md#other-agents).

Run `npm run check` and `git diff --check` before submitting. GitHub requires lint, tests and a production build to pass, and review threads to be resolved. Maintainers can merge their own PRs.

Use synthetic models and remove private project names, session IDs, screenshots, pairing codes and credentials from examples and logs. [Report vulnerabilities privately](https://github.com/brammmieee/InkSpace/security/advisories/new).
