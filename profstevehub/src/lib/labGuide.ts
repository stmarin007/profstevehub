/**
 * Lab Guide import helpers (ADDITIVE — used only by Admin → Lab Guides and the guide viewer).
 *
 *  parseLabGuide(html)  → { title, subtitle, css, sections[] }
 *    • Splits the uploaded guide into tabs using its sidebar nav (#anchor links), falling
 *      back to <section id> / <h2> when there is no nav.
 *    • Sanitizes every section with a strict allow-list (no scripts, event handlers, iframes,
 *      forms or external resources).
 *    • Scopes the guide's own CSS under `.lab-guide-scope` so it can never affect the app.
 *    • Wraps plain-text TARGET_IP / KALI_VM_IP placeholders so the viewer can fill them in.
 *
 *  sanitizeGuideHtml(html) — re-run by the viewer before rendering (defense in depth).
 */

export const GUIDE_SCOPE = 'lab-guide-scope';
/** POD_SERVER = legacy name used by older ITSY 1371 guides; it is filled with the TARGET_IP value. */
export const GUIDE_TOKENS = ['TARGET_IP', 'KALI_VM_IP', 'POD_SERVER'] as const;

export interface GuideSection { id: string; label: string; group: string; num: string; html: string; }
export interface ParsedGuide { title: string; subtitle: string; css: string; sections: GuideSection[]; }

// ── Sanitizer ────────────────────────────────────────────────────────────────
const ALLOWED_TAGS = new Set([
  'section', 'div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em', 'b', 'i', 'u', 's',
  'code', 'pre', 'kbd', 'samp', 'mark', 'small', 'sup', 'sub', 'abbr', 'cite', 'q', 'blockquote',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  'a', 'br', 'hr', 'header', 'footer', 'article', 'figure', 'figcaption', 'details', 'summary',
  'svg', 'g', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'text', 'tspan', 'defs', 'title',
]);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'select', 'textarea', 'link', 'meta', 'noscript', 'template', 'video', 'audio', 'canvas', 'img', 'foreignobject']);
const ALLOWED_ATTRS = new Set([
  'class', 'id', 'title', 'style', 'data-lang', 'data-token', 'start', 'reversed', 'type', 'colspan', 'rowspan', 'scope', 'open', 'aria-label', 'role', 'href',
  // SVG
  'viewbox', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'd', 'cx', 'cy', 'r', 'rx', 'ry',
  'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points', 'transform', 'opacity', 'fill-opacity', 'stroke-opacity', 'text-anchor', 'font-size', 'font-weight', 'xmlns',
]);
const UNSAFE_CSS = /url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding/i;

function cleanNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) return doc.createTextNode(node.textContent ?? '');
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (DROP_WITH_CONTENT.has(tag)) return null;
  if (!ALLOWED_TAGS.has(tag)) {
    // Unknown wrapper → keep its children
    const frag = doc.createDocumentFragment();
    el.childNodes.forEach(c => { const n = cleanNode(c, doc); if (n) frag.appendChild(n); });
    return frag;
  }
  const isSvg = el.namespaceURI === 'http://www.w3.org/2000/svg';
  const out = isSvg ? doc.createElementNS('http://www.w3.org/2000/svg', tag) : doc.createElement(tag);
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    const value = attr.value;
    if (!ALLOWED_ATTRS.has(name) || name.startsWith('on')) continue;
    if (name === 'style' && UNSAFE_CSS.test(value)) continue;
    // Prefix ids/anchors so guide ids can never collide with the app's own ids
    if (name === 'id') { out.setAttribute('id', value.startsWith('lg-') ? value : `lg-${value}`); continue; }
    if (name === 'href') {
      if (value.startsWith('#')) { out.setAttribute('href', value.startsWith('#lg-') ? value : `#lg-${value.slice(1)}`); continue; }
      if (/^https?:\/\//i.test(value)) { out.setAttribute('href', value); out.setAttribute('target', '_blank'); out.setAttribute('rel', 'noopener noreferrer'); }
      continue;
    }
    out.setAttribute(isSvg && name === 'viewbox' ? 'viewBox' : attr.name, value);
  }
  el.childNodes.forEach(c => { const n = cleanNode(c, doc); if (n) out.appendChild(n); });
  return out;
}

export function sanitizeGuideHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<!doctype html><body><div id="__root">${html}</div></body>`, 'text/html');
  const root = doc.getElementById('__root')!;
  const holder = doc.createElement('div');
  root.childNodes.forEach(c => { const n = cleanNode(c, doc); if (n) holder.appendChild(n); });
  return holder.innerHTML;
}

// ── Placeholder tokens ───────────────────────────────────────────────────────
function wrapTokens(root: Element, doc: Document) {
  const tokenRe = new RegExp(`\\b(${GUIDE_TOKENS.join('|')})\\b`, 'g');
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const t of texts) {
    const parent = t.parentElement;
    if (!parent || parent.closest('[data-token]')) continue;
    const trimmed = t.textContent?.trim() ?? '';
    if (parent.classList.contains('ip-token') && (GUIDE_TOKENS as readonly string[]).includes(trimmed)) {
      parent.setAttribute('data-token', trimmed);
      continue;
    }
    const text = t.textContent ?? '';
    if (!tokenRe.test(text)) continue;
    tokenRe.lastIndex = 0;
    const frag = doc.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(tokenRe)) {
      if (m.index! > last) frag.appendChild(doc.createTextNode(text.slice(last, m.index)));
      const span = doc.createElement('span');
      span.className = 'ip-token';
      span.setAttribute('data-token', m[1]);
      span.textContent = m[1];
      frag.appendChild(span);
      last = m.index! + m[1].length;
    }
    if (last < text.length) frag.appendChild(doc.createTextNode(text.slice(last)));
    t.replaceWith(frag);
  }
}

/**
 * Viewer-side: wraps any plain-text placeholders that a stored guide doesn't already mark
 * (e.g. POD_SERVER in guides uploaded before it was supported). Already-wrapped tokens are left alone.
 */
export function wrapGuideTokens(html: string): string {
  const doc = new DOMParser().parseFromString(`<!doctype html><body><div id="__root">${html}</div></body>`, 'text/html');
  const root = doc.getElementById('__root')!;
  wrapTokens(root, doc);
  return root.innerHTML;
}

/** Which placeholders a guide actually uses (checked across ALL sections). */
export function detectGuideTokens(sections: { html: string }[]): { target: boolean; kali: boolean } {
  const all = sections.map(s => s.html).join('\n');
  return { target: /\b(TARGET_IP|POD_SERVER)\b/.test(all), kali: /\bKALI_VM_IP\b/.test(all) };
}

// ── CSS scoping (uses the browser's own CSS parser) ─────────────────────────
function scopeSelector(sel: string): string {
  const s = sel.trim();
  if (!s) return s;
  const root = `.${GUIDE_SCOPE}`;
  if (/^(:root|html|body)$/i.test(s)) return root;
  const replaced = s.replace(/^(:root|html|body)\b/i, root);
  return replaced.startsWith(root) ? replaced : `${root} ${s}`;
}
function scopeRules(rules: CSSRuleList): string {
  let out = '';
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule) {
      const sel = rule.selectorText.split(',').map(scopeSelector).join(', ');
      const body = rule.style.cssText;
      if (UNSAFE_CSS.test(body)) continue;
      out += `${sel} { ${body} }\n`;
    } else if (rule instanceof CSSMediaRule) {
      out += `@media ${rule.media.mediaText} {\n${scopeRules(rule.cssRules)}}\n`;
    } else if (rule instanceof CSSKeyframesRule) {
      out += `${rule.cssText}\n`;
    } // @import, @font-face, etc. are dropped
  }
  return out;
}
export function scopeCss(css: string): string {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    return scopeRules(sheet.cssRules);
  } catch { return ''; }
}

// ── Main parser ──────────────────────────────────────────────────────────────
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'section';

export function parseLabGuide(html: string): ParsedGuide {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const css = scopeCss(Array.from(doc.querySelectorAll('style')).map(s => s.textContent ?? '').join('\n'));

  const h1 = doc.querySelector('h1')?.textContent?.trim() ?? '';
  const title = h1 || doc.title.trim() || 'Lab Guide';
  const subtitle = doc.title.trim() && doc.title.trim() !== title ? doc.title.trim() : '';

  // Remove page chrome the app replaces with native UI
  doc.querySelectorAll('script, .target-ip-bar, .back-to-top, .mobile-topbar, .sidebar-backdrop').forEach(n => n.remove());

  // Tab plan from the sidebar navigation (ordered anchors + group labels)
  const plan: { id: string; label: string; group: string; num: string }[] = [];
  const nav = doc.querySelector('aside nav, nav');
  if (nav) {
    let group = '';
    const groupLabel = nav.closest('aside')?.querySelector('.nav-group-label');
    if (groupLabel && !nav.contains(groupLabel)) group = groupLabel.textContent?.trim() ?? '';
    nav.querySelectorAll('a[href^="#"], .nav-group-label').forEach(n => {
      if (n.classList.contains('nav-group-label')) { group = n.textContent?.trim() ?? ''; return; }
      const id = (n.getAttribute('href') ?? '').slice(1);
      if (!id || plan.some(p => p.id === id)) return;
      const num = n.querySelector('.nav-num')?.textContent?.trim() ?? '';
      const label = Array.from(n.querySelectorAll('span')).filter(s => !s.classList.contains('nav-num')).map(s => s.textContent?.trim()).join(' ') || n.textContent?.trim() || id;
      plan.push({ id, label, group, num });
    });
  }
  doc.querySelectorAll('aside, nav').forEach(n => n.remove());

  const main = doc.querySelector('main') ?? doc.body;
  wrapTokens(main, doc);

  const sections: GuideSection[] = [];
  const planIds = new Set(plan.map(p => p.id));
  if (plan.length > 0) {
    let current: { meta: typeof plan[number]; nodes: Element[] } | null = null;
    const pending: Element[] = [];
    for (const child of Array.from(main.children)) {
      const id = child.id;
      if (id && planIds.has(id)) {
        if (current) sections.push(finish(current.meta, current.nodes));
        current = { meta: plan.find(p => p.id === id)!, nodes: [...pending.splice(0), child] };
      } else if (current) current.nodes.push(child);
      else pending.push(child);
    }
    if (current) sections.push(finish(current.meta, current.nodes));
  } else {
    // Fallback: each <section> (or h2 block) is a tab
    const blocks = Array.from(main.querySelectorAll(':scope > section'));
    (blocks.length ? blocks : [main]).forEach((b, i) => {
      const label = b.querySelector('h2, h1, h3')?.textContent?.trim() ?? `Section ${i + 1}`;
      sections.push(finish({ id: b.id || `${slug(label)}-${i}`, label, group: '', num: String(i).padStart(2, '0') }, [b]));
    });
  }
  return { title, subtitle, css, sections };

  function finish(meta: { id: string; label: string; group: string; num: string }, nodes: Element[]): GuideSection {
    return { id: slug(meta.id), label: meta.label, group: meta.group, num: meta.num, html: sanitizeGuideHtml(nodes.map(n => n.outerHTML).join('\n')) };
  }
}
