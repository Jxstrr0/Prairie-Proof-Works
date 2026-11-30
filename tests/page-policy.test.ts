// The page's safety policy (src/pwa/page-policy.ts): the built page must
// carry it, before any script, and it must keep outside code out.
import { describe, expect, it } from 'vitest';
import { inlineScriptHashes, pagePolicy, withPolicy } from '../src/pwa/page-policy';

const PAGE = `<!doctype html><html><head><meta charset="utf-8" /><title>t</title><script>window.x=1</script><script type="module" src="./a.js"></script></head><body></body></html>`;

describe('page policy', () => {
  it('goes in right after the charset line, before any script', () => {
    const out = withPolicy(PAGE);
    const at = out.indexOf('http-equiv="Content-Security-Policy"');
    expect(at).toBeGreaterThan(out.indexOf('<meta charset'));
    expect(at).toBeLessThan(out.indexOf('<script'));
  });

  it('allows inline scripts only by fingerprint, and never eval or inline handlers', () => {
    expect(inlineScriptHashes(PAGE)).toHaveLength(1);
    const policy = pagePolicy(PAGE);
    const scripts = policy.split('; ').find((d) => d.startsWith('script-src')) ?? '';
    expect(scripts).toContain(inlineScriptHashes(PAGE)[0]);
    expect(scripts).not.toMatch(/'unsafe-inline'|'unsafe-eval'|\*/);
  });

  it('only lets the page talk to its own address and the visit counter', () => {
    const connect = pagePolicy(PAGE).split('; ').find((d) => d.startsWith('connect-src')) ?? '';
    expect(connect).toBe("connect-src 'self' blob: https://cloudflareinsights.com");
    expect(pagePolicy(PAGE)).toContain("object-src 'none'");
    expect(pagePolicy(PAGE)).toContain("base-uri 'self'");
  });

  it('refuses to add a second policy', () => {
    expect(() => withPolicy(withPolicy(PAGE))).toThrow();
  });
});
