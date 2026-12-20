import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    license: { fileName: "THIRD_PARTY_LICENSES.md" },
    // The viewer's CSP only permits fonts served from this origin.
    assetsInlineLimit: (path) =>
      /\.(woff2?|ttf)$/i.test(path) ? false : undefined,
  },
  plugins: [
    {
      name: "inkspace-ui-version",
      apply: "build",
      writeBundle({ dir }) {
        // Android's WebAPK installer downloads icons without the pairing cookie.
        // Embed the artwork in the authenticated manifest; leave all routes private.
        const path = join(dir, "manifest.webmanifest");
        const manifest = JSON.parse(readFileSync(path, "utf8"));
        for (const icon of manifest.icons) {
          const bytes = readFileSync(join(dir, icon.src));
          icon.src = `data:${icon.type};base64,${bytes.toString("base64")}`;
        }
        writeFileSync(path, JSON.stringify(manifest));
      },
      transformIndexHtml(html) {
        // Vite has already inserted content-hashed scripts and styles.
        const hash = createHash("sha256").update(html);
        for (const file of readdirSync("public", { withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => entry.name)
          .sort())
          hash.update(file).update(readFileSync(`public/${file}`));
        return [
          {
            tag: "meta",
            attrs: {
              name: "inkspace-ui",
              content: hash.digest("hex").slice(0, 20),
            },
          },
        ];
      },
    },
  ],
});
