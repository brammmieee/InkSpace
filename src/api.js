import { pairingPath } from "../config/sharing.js";
export const projectBase =
  location.pathname.match(/^\/p\/[a-zA-Z0-9-]+(?=\/|$)/)?.[0] || "";

export async function api(path, method = "GET", body) {
  const file = body instanceof File;
  const res = await fetch(
    (path === "projects" ? "" : projectBase) + "/api/" + path,
    {
      method,
      headers:
        path.startsWith("build/") || path === "projects"
          ? { "X-InkSpace-Build": "1", "Content-Type": "application/json" }
          : path === pairingPath
            ? { "X-Markup-Pair": "1" }
            : body
              ? {
                  "Content-Type": file
                    ? "model/gltf-binary"
                    : "application/json",
                }
              : {},
      body: file ? body : JSON.stringify(body),
    },
  );
  if (res.ok) return res.json();
  const data = await res.json().catch(() => ({
    error:
      res.status === 413
        ? "File exceeds the upload limit."
        : "Unexpected server response.",
  }));
  throw Object.assign(Error(data.error || "Request failed"), {
    status: res.status,
  });
}
