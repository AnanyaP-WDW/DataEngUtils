import { createTestLicenseKey } from "../src/test/license-keys.ts";

const email = process.argv[2] ?? "qa@dataengutils.com";

const key = await createTestLicenseKey({ email });
console.log(key);
