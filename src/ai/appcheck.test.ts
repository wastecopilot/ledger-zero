import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) && !/\.test\./.test(f) ? [p] : [];
});

describe('App Check debug token', () => {
  it('is read only inside the DEV-only branch of src/ai/firebase.ts', () => {
    const hits = files(join(process.cwd(), 'src')).flatMap((p) => {
      const src = readFileSync(p, 'utf-8');
      return [...src.matchAll(/\.VITE_APPCHECK_DEBUG_TOKEN/g)].map((m) => ({ p, src, i: m.index! }));
    }).filter(({ src, i }) => !/^\s*(\/\/|\*)/.test(src.slice(src.lastIndexOf('\n', i) + 1, i))); // ignore comments
    expect(hits).toHaveLength(1);
    const { p, src, i } = hits[0];
    expect(p.replace(/\\/g, '/')).toMatch(/src\/ai\/firebase\.ts$/);
    const branch = src.lastIndexOf('if (import.meta.env.DEV) {', i);
    expect(branch).toBeGreaterThan(-1);
    // no closing of that block between the DEV check and the read
    const between = src.slice(branch, i);
    expect((between.match(/{/g) ?? []).length).toBeGreaterThan((between.match(/}/g) ?? []).length);
  });
  it('import.meta.env is never used as a whole object (that would inline every VITE_ variable)', () => {
    const offenders = files(join(process.cwd(), 'src')).filter((p) => /import\.meta\.env(?![.\w])/.test(readFileSync(p, 'utf-8').replace(/\/\/.*$/gm, '')));
    expect(offenders).toEqual([]);
  });
  it('production uses reCAPTCHA Enterprise by default and v3 on request', () => {
    const src = readFileSync(join(process.cwd(), 'src/ai/firebase.ts'), 'utf-8');
    expect(src).toMatch(/recaptchaProvider === 'v3' \? new ReCaptchaV3Provider\(recaptchaSiteKey\) : new ReCaptchaEnterpriseProvider\(recaptchaSiteKey\)/);
    expect(src.indexOf('initializeAppCheck(')).toBeLessThan(src.indexOf('getAI(app'));
  });
});
