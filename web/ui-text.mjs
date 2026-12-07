// Translate app-owned source strings before inserting project data into the UI.
let messages = Object.create(null);
export function setUiMessages(next) {
  messages = next && typeof next === 'object' ? next : Object.create(null);
}
function lookup(source) {
  const key = source.trim();
  if (!Object.hasOwn(messages, key) || typeof messages[key] !== 'string') return source;
  return source.replace(key, () => messages[key]);
}
export function uiText(source, ...values) {
  if (typeof source === 'string') return lookup(source);
  const key = source.reduce((text, part, i) => text + '{' + (i - 1) + '}' + part);
  return lookup(key).replace(/\{(\d+)\}/g, (token, i) => i < values.length ? String(values[i]) : token);
}
const escapeHtml = text => text.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
function markupPart(source) {
  const translate = raw => {
    const text = lookup(raw);
    return text === raw ? raw : escapeHtml(text);
  };
  // Preserve the underlying value of options whose label doubles as their value.
  source = source.replace(/<option(\s[^<>]*?)?>([^<>]+)<\/option>/gi,(original,attrs = '',label) =>
    /\bvalue\s*=/i.test(attrs) || lookup(label) === label ? original :
      '<option' + attrs + ' value="' + label.replace(/"/g,'&quot;') + '">' + label + '</option>');
  return source.replace(/(<[^<>]*>?|[^<>]+|[<>])/g, (part, _match, offset) => {
    const partialTag = offset === 0 && source[part.length] === '>';
    if (part.startsWith('<') || partialTag || (offset===0 && /\b(?:aria-label|placeholder|title|alt)="/.test(part))) {
      return part.replace(/\b(aria-label|placeholder|title|alt)="([^"]*)"/g, (_, attr, value) => attr + '="' + translate(value) + '"');
    }
    // A tag split by an interpolation can begin or end mid-attribute.
    return /[="{}]/.test(part) ? part : translate(part);
  });
}
export function uiMarkup(source, ...values) {
  if (typeof source === 'string') return markupPart(source);
  return source.slice(1).reduce((text, part, i) => text + String(values[i]) + markupPart(part), markupPart(source[0]));
}
