import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// The README graphics (.github/assets/*.svg) are generated from coverage.json and the v1.0 manifest. If the data
// changes, the committed SVGs must be regenerated with `npm run readme:assets`, or this test fails.
describe('README graphics', () => {
  it('match what scripts/readme-assets.mjs generates from the current data', () => {
    let output = '';
    let status = 0;
    try {
      output = execFileSync(process.execPath, [join(root, 'scripts', 'readme-assets.mjs'), '--check'], { cwd: root, encoding: 'utf8', stdio: 'pipe' });
    } catch (err) {
      const e = err as { status?: number; stdout?: string; stderr?: string };
      status = e.status ?? 1;
      output = `${e.stdout ?? ''}${e.stderr ?? ''}`;
    }
    expect(output, output).toMatch(/README graphics up to date/);
    expect(status).toBe(0);
  });
});
