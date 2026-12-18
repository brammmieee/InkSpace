// GLB 2.0: 12-byte file header followed by an 8-byte header per chunk.
const word = Uint32Array.BYTES_PER_ELEMENT;
const header = 3 * word;
const jsonStart = header + 2 * word;
const glbVersion = 2;
export function validateGlb(bytes) {
  if (
    !Buffer.isBuffer(bytes) ||
    bytes.length < jsonStart ||
    bytes.toString("ascii", 0, word) !== "glTF" ||
    bytes.readUInt32LE(word) !== glbVersion ||
    bytes.readUInt32LE(2 * word) !== bytes.length
  )
    throw Error("Expected a GLB 2.0 file");
  const end = jsonStart + bytes.readUInt32LE(header);
  if (end > bytes.length) throw Error("Truncated GLB JSON chunk");
  const doc = JSON.parse(bytes.toString("utf8", jsonStart, end));
  const resources = [...(doc.buffers || []), ...(doc.images || [])];
  if (
    !doc.meshes?.length ||
    resources.some((x) => x.uri && !x.uri.startsWith("data:"))
  )
    throw Error("Use a self-contained GLB with mesh geometry");
}
