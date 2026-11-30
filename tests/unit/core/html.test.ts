import { describe, expect, it } from 'vitest';
import { escapeHtml, html, raw, SafeHtml } from '../../../src/core/html';

describe('html template', () => {
  it('escapes interpolated strings', () => {
    const name = '<img src=x onerror=alert(1)> & "quotes" \'single\'';
    expect(html`<b>${name}</b>`.value).toBe(
      '<b>&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quotes&quot; &#39;single&#39;</b>',
    );
  });

  it('escapes attribute values', () => {
    const id = '" onclick="evil()';
    expect(html`<button data-id="${id}">`.value).toBe('<button data-id="&quot; onclick=&quot;evil()">');
  });

  it('keeps nested templates and raw markup', () => {
    const inner = html`<i>${'a<b'}</i>`;
    expect(html`<p>${inner}${raw('<svg/>')}</p>`.value).toBe('<p><i>a&lt;b</i><svg/></p>');
  });

  it('joins arrays and skips empty values', () => {
    expect(html`${[1, 2, 3].map((n) => html`<li>${n}</li>`)}`.value).toBe('<li>1</li><li>2</li><li>3</li>');
    expect(html`${null}${undefined}${false}${0}${''}`.value).toBe('0');
  });

  it('works with string conversion', () => {
    expect(String(new SafeHtml('<x>'))).toBe('<x>');
    expect(escapeHtml(null)).toBe('');
  });
});
