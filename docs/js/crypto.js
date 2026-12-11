function bytesFromBase64(value) {
  const binary = atob(String(value ?? ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function decryptBundle(payload, password) {
  if (!payload || payload.kdf !== "PBKDF2-SHA256" || payload.algo !== "AES-256-GCM") {
    throw Object.assign(new Error("format"), { code: "format" });
  }
  const iterations = Number(payload.iterations);
  if (!Number.isFinite(iterations) || iterations < 300000) {
    throw Object.assign(new Error("format"), { code: "format" });
  }
  try {
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    const key = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: bytesFromBase64(payload.salt),
        iterations,
        hash: "SHA-256",
      },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"],
    );
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytesFromBase64(payload.iv) },
      key,
      bytesFromBase64(payload.ciphertext),
    );
    const bundle = JSON.parse(new TextDecoder().decode(plain));
    if (!bundle || bundle.v !== 1 || !bundle.datasets || typeof bundle.datasets !== "object") {
      throw Object.assign(new Error("format"), { code: "format" });
    }
    return bundle;
  } catch (error) {
    if (error && (error.code === "format" || error instanceof SyntaxError)) {
      throw Object.assign(new Error("format"), { code: "format" });
    }
    throw Object.assign(new Error("password"), { code: "password" });
  }
}
