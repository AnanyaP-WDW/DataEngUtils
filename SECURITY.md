# Security Policy

## Client-Side Security Model

DataEngUtils runs **100% client-side** in the browser:

- No user files, SQL queries, JSON payloads, tokens, or schemas are ever uploaded to a server.
- Parquet and Avro parsing runs inside a **Rust → WebAssembly** engine (`arrow-rs` + `apache-avro`) isolated in a dedicated Web Worker.
- Default and self-hosted builds make **zero outbound network requests** and enforce a strict Content Security Policy (`docker/nginx.conf`, `public/_headers`), verified automatically on every Playwright E2E test.

## Reporting a Vulnerability

If you discover a security vulnerability (such as an XSS vector, CSP bypass, memory-safety issue in the WASM engine, or accidental data leakage), please report it privately instead of opening a public GitHub issue:

- **GitHub Private Vulnerability Reporting:** Use the **Security → Advisories → Report a vulnerability** button on this repository (preferred once public).
- **Email:** `pathakananya95@gmail.com` with subject `[DataEngUtils Security] <short summary>`.

Please include reproduction steps, affected browser/OS versions, and sample input if applicable. You can expect an acknowledgement within 72 hours.
