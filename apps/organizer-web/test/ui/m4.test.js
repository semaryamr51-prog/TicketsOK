import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';

const here = path.dirname(fileURLToPath(import.meta.url));

test('M4 bookings and individual QR tickets integrate with authentication, checkout and feedback', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'tickets-ok-booking-ui-'));
  const outfile = path.join(directory, 'bundle.js');
  let window;
  try {
    await build({
      entryPoints: [path.join(here, 'm4-scenarios.jsx')],
      bundle: true, format: 'iife', platform: 'browser', outfile,
      loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.css': 'empty' },
      define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"development"' },
      jsx: 'transform', logLevel: 'silent',
    });
    const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
      url: 'http://localhost:5174/', runScripts: 'outside-only', pretendToBeVisual: true,
      virtualConsole: new VirtualConsole(),
    });
    window = dom.window;
    window.MessageChannel = class {
      constructor() {
        const channel = this;
        this.port1 = { onmessage: null };
        this.port2 = { postMessage: () => setTimeout(() => channel.port1.onmessage?.({}), 0) };
      }
    };
    window.TextEncoder = TextEncoder;
    window.TextDecoder = TextDecoder;
    window.eval(readFileSync(outfile, 'utf8'));
    const results = await window.__runM4();
    const failed = Array.from(results).filter(([, ok]) => !ok).map(([name, , detail]) => `${name}: ${detail}`);
    assert.equal(failed.length, 0, failed.join('\n'));
    assert.ok(results.length >= 20);
  } finally {
    window?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
