// The page's safety policy (a Content-Security-Policy), written into the
// built index.html by the `ppw-page-policy` plugin in vite.config.ts.
//
// The policy is a list the browser enforces: which files the page may run
// and where it may send anything. Code slipped in from anywhere else (a
// tampered package, or markup carried in by a hostile save code) is
// refused, and so is sending a save to an outside address. On 30 Nov 2026 a
// hostile save could run its own code on Standings and Calendar (fixed in
// 1.24.0.2); with this policy it would have been refused even before the fix.
//
// Adding something from another address (a font host, the asset host for a
// big sound pack) means adding that address here in the same PR, or the
// browser will block it. `npm run dev` has no policy; only builds do.
// Adapted from Hull-Down scripts/page-policy.mjs (2026-11-30).
import { createHash } from 'node:crypto';

/** Cloudflare Web Analytics, the one outside address the game uses (CLAUDE.md, Code). */
const COUNTER_SCRIPT = 'https://static.cloudflareinsights.com';
const COUNTER_REPORT = 'https://cloudflareinsights.com';

/** The sha256 fingerprint of each inline script in the page, in the form the policy wants. */
export function inlineScriptHashes(html: string): string[] {
  const hashes: string[] = [];
  for (const match of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    if (/\ssrc\s*=/.test(match[1] ?? '')) continue;
    hashes.push(`'sha256-${createHash('sha256').update(match[2] ?? '').digest('base64')}'`);
  }
  return hashes;
}

/** The policy for a built page. Everything is the game's own files unless a line says otherwise. */
export function pagePolicy(html: string): string {
  return [
    "default-src 'self'",
    // The game's own scripts, any inline script by fingerprint, and the visit counter. No eval.
    // 'wasm-unsafe-eval' lets the 3D kit's model unpacker (three.js's meshopt decoder,
    // WebAssembly built into the game's own script) start; it does not allow eval of text.
    ['script-src', "'self'", "'wasm-unsafe-eval'", ...inlineScriptHashes(html), COUNTER_SCRIPT].join(' '),
    // Screens set sizes and colours with style attributes.
    "style-src 'self' 'unsafe-inline'",
    // The 3D kit's textures and the backup file are made in the browser (blob: and data:).
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "media-src 'self' blob:",
    // The game fetches only its own files; blob: is the 3D kit reading its own textures.
    `connect-src 'self' blob: ${COUNTER_REPORT}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
}

/** The page with the policy as the first thing after the charset line, before any script. */
export function withPolicy(html: string): string {
  if (html.includes('http-equiv="Content-Security-Policy"')) throw new Error('The page already has a policy.');
  const charset = /<meta charset="[^"]*"\s*\/?>/i;
  if (!charset.test(html)) throw new Error('No charset line to put the policy after.');
  const policy = pagePolicy(html).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return html.replace(charset, (line) => `${line}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
}
