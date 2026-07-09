export type HashAlgorithm = "md5" | "sha1" | "sha256" | "sha384" | "sha512";

export const HASH_ALGORITHMS: { value: HashAlgorithm; label: string }[] = [
  { value: "sha256", label: "SHA-256" },
  { value: "sha512", label: "SHA-512" },
  { value: "sha384", label: "SHA-384" },
  { value: "sha1", label: "SHA-1" },
  { value: "md5", label: "MD5" },
];

export const DEFAULT_HASH_ALGORITHM: HashAlgorithm = "sha256";

const SHA_NAMES: Record<Exclude<HashAlgorithm, "md5">, string> = {
  sha1: "SHA-1",
  sha256: "SHA-256",
  sha384: "SHA-384",
  sha512: "SHA-512",
};

async function webCryptoHash(algorithm: Exclude<HashAlgorithm, "md5">, data: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest(SHA_NAMES[algorithm], data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compact MD5 (RFC 1321) — ponytail: pure JS, ~60 lines, no dep needed
function md5(input: string): string {
  const msg = new TextEncoder().encode(input);
  const n = msg.length;

  const padding = (64 - ((n + 9) % 64)) % 64;
  const s = new Uint8Array(n + 1 + padding + 8);
  s.set(msg);
  s[n] = 0x80;
  const bits = BigInt(n) * 8n;
  const dv = new DataView(s.buffer);
  dv.setUint32(s.length - 8, Number(bits & 0xffffffffn), true);
  dv.setUint32(s.length - 4, Number(bits >> 32n), true);

  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;

  const S = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  const K = new Int32Array([0xd76aa478,0xe8c7b756,0x242070db,0xc1bdceee,0xf57c0faf,0x4787c62a,0xa8304613,0xfd469501,0x698098d8,0x8b44f7af,0xffff5bb1,0x895cd7be,0x6b901122,0xfd987193,0xa679438e,0x49b40821,0xf61e2562,0xc040b340,0x265e5a51,0xe9b6c7aa,0xd62f105d,0x02441453,0xd8a1e681,0xe7d3fbc8,0x21e1cde6,0xc33707d6,0xf4d50d87,0x455a14ed,0xa9e3e905,0xfcefa3f8,0x676f02d9,0x8d2a4c8a,0xfffa3942,0x8771f681,0x6d9d6122,0xfde5380c,0xa4beea44,0x4bdecfa9,0xf6bb4b60,0xbebfbc70,0x289b7ec6,0xeaa127fa,0xd4ef3085,0x04881d05,0xd9d4d039,0xe6db99e5,0x1fa27cf8,0xc4ac5665,0xf4292244,0x432aff97,0xab9423a7,0xfc93a039,0x655b59c3,0x8f0ccc92,0xffeff47d,0x85845dd1,0x6fa87e4f,0xfe2ce6e0,0xa3014314,0x4e0811a1,0xf7537e82,0xbd3af235,0x2ad7d2bb,0xeb86d391]);

  const rotl = (x: number, c: number) => (x << c) | (x >>> (32 - c));

  for (let off = 0; off < s.length; off += 64) {
    const M = new Int32Array(s.buffer, off, 16);
    let A = a0, B = b0, C = c0, D = d0;

    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }

      F = (F + A + K[i] + M[g]) | 0;
      A = D; D = C; C = B;
      B = (B + rotl(F, S[i])) | 0;
    }

    a0 = (a0 + A) | 0;
    b0 = (b0 + B) | 0;
    c0 = (c0 + C) | 0;
    d0 = (d0 + D) | 0;
  }

  const toHex = (x: number) => {
    const bytes = [(x >>> 0) & 0xff, (x >>> 8) & 0xff, (x >>> 16) & 0xff, (x >>> 24) & 0xff];
    return bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
  };
  return toHex(a0) + toHex(b0) + toHex(c0) + toHex(d0);
}

export async function hashInput(input: string, algorithm: HashAlgorithm): Promise<string> {
  if (!input) return "";
  const data = new TextEncoder().encode(input);
  if (algorithm === "md5") return md5(input);
  return webCryptoHash(algorithm, data);
}

export async function hashAll(input: string): Promise<string> {
  if (!input) return "";
  const data = new TextEncoder().encode(input);
  const lines: string[] = [];
  for (const algo of HASH_ALGORITHMS) {
    const digest = algo.value === "md5" ? md5(input) : await webCryptoHash(algo.value, data);
    lines.push(`${algo.label.padEnd(8)} ${digest}`);
  }
  return lines.join("\n");
}
