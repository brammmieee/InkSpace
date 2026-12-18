import { transports } from "../config/sharing.js";

export async function api(path, method = "GET", body) {
  const file = body instanceof File;
  const res = await fetch("/api/" + path, {
    method,
    headers: path.startsWith("build/")
      ? { "X-InkSpace-Build": "1", "Content-Type": "application/json" }
      : Object.hasOwn(transports, path)
        ? { "X-Markup-Pair": "1" }
        : body
          ? { "Content-Type": file ? "model/gltf-binary" : "application/json" }
          : {},
    body: file ? body : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Request failed");
  return data;
}
