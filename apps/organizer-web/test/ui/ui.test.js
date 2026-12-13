import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';

const here = path.dirname(fileURLToPath(import.meta.url));

const stubGlob = {
  name: 'stub-glob',
  setup(builder) {
    builder.onLoad({ filter: /FlagAttendeeSlot\.jsx$/ }, (args) => ({
      contents: readFileSync(args.path, 'utf8').replace(/import\.meta\.glob\([^)]*\)/, '{}'),
      loader: 'jsx',
      resolveDir: path.dirname(args.path),
    }));
  },
};

test('organizer screens, check-in and QR work against a mocked API', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'tickets-ok-ui-'));
  const outfile = path.join(dir, 'bundle.js');
  let window;
  try {
    await build({
      entryPoints: [path.join(here, 'scenarios.jsx')],
      bundle: true,
      format: 'iife',
      platform: 'browser',
      outfile,
      loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.css': 'empty' },
      define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"development"' },
      jsx: 'transform',
      plugins: [stubGlob],
      logLevel: 'silent',
    });
    const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
      url: 'http://localhost:5173/',
      runScripts: 'outside-only',
      pretendToBeVisual: true,
      virtualConsole: new VirtualConsole(),
    });
    window = dom.window;
    window.scrollTo = () => {};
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
    const results = await window.__run();
    const failed = Array.from(results).filter(([, ok]) => !ok).map(([name, , detail]) => `${name}: ${detail}`);
    assert.equal(failed.length, 0, failed.join('\n'));
    assert.ok(results.length >= 20);
  } finally {
    window?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
