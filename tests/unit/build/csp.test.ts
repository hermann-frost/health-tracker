import { describe, expect, it } from 'vitest';
import { buildCspPolicy, CSP_DIRECTIVES } from '../../../build/csp';

/**
 * The Content Security Policy is the technical guarantee that the app cannot send data
 * anywhere: the browser blocks every request to another origin.
 */
describe('Content Security Policy', () => {
  const policy = buildCspPolicy();
  const directive = (name: string) => CSP_DIRECTIVES[name];

  it('only allows connections to the app itself', () => {
    expect(directive('connect-src')).toBe("'self'");
    expect(directive('default-src')).toBe("'self'");
  });

  it('blocks forms, plugins and foreign scripts', () => {
    expect(directive('form-action')).toBe("'none'");
    expect(directive('object-src')).toBe("'none'");
    expect(directive('script-src')).toBe("'self'");
    expect(policy).not.toMatch(/https?:|\*|unsafe-eval/);
  });

  it('renders all directives separated by semicolons', () => {
    expect(policy.split('; ')).toHaveLength(Object.keys(CSP_DIRECTIVES).length);
  });
});
