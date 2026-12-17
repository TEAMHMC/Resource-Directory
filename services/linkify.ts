/**
 * Turns Sunny's plain text into pieces, some of them links.
 *
 * Sunny writes a tool or a page the way a person would say it, "eventfinder.healthmatters.clinic", with no
 * https:// and often with no path. Those still have to be clickable. What becomes a link:
 *   - [label](https://...)       shown as the label
 *   - https://... and http://...
 *   - any healthmatters.clinic address, with or without www, a subdomain or a path
 *   - an email address, as a mailto link
 * Only http, https and mailto are ever produced, so nothing the model writes can become a script link.
 * Punctuation that ends a sentence or closes a bracket stays outside the link.
 *
 * The same file lives in the website widget, the Resource Directory and the Client Hub.
 */
export interface LinkPart { text: string; href?: string }

const HMC_HOST = '(?:[a-z0-9-]+\\.)*healthmatters\\.clinic';
const TOKEN = new RegExp(
  '\\[([^\\]\\n]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)'                       // 1 label, 2 url
  + '|(https?:\\/\\/[^\\s<>]+)'                                            // 3 full url
  + '|([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)+)'             // 4 email
  + '|(' + HMC_HOST + '(?::\\d+)?(?:\\/[^\\s<>]*)?)',                      // 5 bare HMC address
  'gi',
);

/** Where a link really ends. Sentence punctuation and an unmatched closing bracket belong to the sentence. */
function trimEnd(s: string): string {
  let out = s;
  for (;;) {
    const last = out[out.length - 1];
    if (!last) return out;
    if (/[.,;:!?'"]/.test(last)) { out = out.slice(0, -1); continue; }
    if (last === ')' && (out.match(/\(/g) || []).length < (out.match(/\)/g) || []).length) { out = out.slice(0, -1); continue; }
    if (last === ']' && (out.match(/\[/g) || []).length < (out.match(/\]/g) || []).length) { out = out.slice(0, -1); continue; }
    return out;
  }
}

export function linkify(text: string): LinkPart[] {
  const parts: LinkPart[] = [];
  let at = 0;
  const push = (t: string, href?: string) => { if (t) parts.push(href ? { text: t, href } : { text: t }); };
  TOKEN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN.exec(text)) !== null) {
    const start = m.index;
    // A bare address in the middle of a longer word or an email is not a link of its own.
    if (m[5] && start > 0 && /[A-Za-z0-9@._\-/]/.test(text[start - 1])) continue;
    push(text.slice(at, start));
    if (m[1]) { push(m[1], m[2]); at = TOKEN.lastIndex; continue; }
    const raw = m[3] || m[4] || m[5];
    const shown = m[4] ? raw : trimEnd(raw);
    const href = m[4] ? `mailto:${shown}` : /^https?:\/\//i.test(shown) ? shown : `https://${shown}`;
    push(shown, href);
    at = start + shown.length;
    TOKEN.lastIndex = at;
  }
  push(text.slice(at));
  return parts;
}
