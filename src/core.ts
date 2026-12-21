/** Decisions shared by the Devvit adapter, integration tests and offline preview. */
export type ItemId = `t1_${string}` | `t3_${string}`;
export type Mode = 'off' | 'manual' | 'auto';
export type Pixel = '0.14' | '0.50' | '0.99';
export type Gate = 'signed' | Pixel;
export type Policy = { mode: Mode; gate: Gate };
export const MAX_IMAGES = 20;
export const MAX_BYTES = 12 * 1024 * 1024;
export function isItem(value: unknown): value is ItemId {
  return typeof value === 'string' && /^t[13]_[a-z0-9]{1,18}$/.test(value);
}
export function selection(value: unknown): string {
  if (Array.isArray(value) && value.length === 1) value = value[0];
  return typeof value === 'string' ? value : '';
}
export function policy(mode: unknown, gate: unknown): Policy {
  const m = selection(mode), g = selection(gate);
  return {
    mode: m === 'auto' || m === 'manual' ? m : 'off',
    gate: g === '0.14' || g === '0.50' || g === '0.99' ? g : 'signed'
  };
}
export function canReview(userId: string | undefined, actual: string | undefined, perms: readonly string[]): boolean {
  return !!userId && actual === userId && (perms.includes('all') || perms.includes('posts'));
}

export function imageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 1536 || /[\s\\#]/.test(value)) return;
  const cleaned = value.replace(/&amp;/g, '&');
  // HTTPS, two literal origins, one static image filename. No credentials, ports or path traversal.
  if (!/^https:\/\/(?:i|preview)\.redd\.it\/[a-zA-Z0-9_-]{1,320}\.(?:jpg|jpeg|webp|png)(?:\?[a-zA-Z0-9&=_.%+,-]{1,1024})?$/i.test(cleaned)) return;
  try {
    const url = new URL(cleaned);
    if (url.hostname !== 'i.redd.it' && url.hostname !== 'preview.redd.it') return;
    if (url.hostname === 'i.redd.it') url.search = '';
    return url.href;
  } catch { return; }
}

export type Source = {
  url?: string;
  body?: string;
  html?: string;
  gallery?: readonly string[];
  attached?: readonly string[];
  hasMedia?: boolean;
};
export type Images = { urls: string[]; unavailable: number };
export function mediaId(value:string) {
  const u=new URL(value), name=u.pathname.slice(1).split('.')[0]!;
  return u.hostname==='preview.redd.it' ? name.match(/-v0-([A-Za-z0-9]+)$/)?.[1] ?? name : name;
}
export function extract(source: Source): Images {
  const links = new Map<string,string>();
  const unsupported = new Set<string>();
  const tokens = new Set<string>();
  const add = (candidate: string, attachment: boolean) => {
    const url = imageUrl(candidate);
    if (url) {
      const key = mediaId(url);
      if (!links.has(key) || new URL(url).hostname === 'i.redd.it') links.set(key, url);
    }
    else if (attachment) unsupported.add(candidate);
  };
  if (source.url) add(source.url, false);
  for (const u of source.gallery ?? []) add(u, true);
  for (const u of source.attached ?? []) add(u, true);
  // Body text, arbitrary hyperlinks and thumbnails are not scanned.
  for (const match of (source.body ?? '').matchAll(/!\[[^\]\r\n]{0,180}\]\(\s*<?([^()<>\s]{1,1800})>?(?:\s+"[^"]*")?\s*\)/g)) {
    const ref = match[1]!;
    if (/^[a-z0-9_-]{2,80}$/i.test(ref)) tokens.add(ref);
    else add(ref, true);
  }
  for (const match of (source.html ?? '').matchAll(/<img\s[^>]{0,900}?\bsrc\s*=\s*["']([^"']{1,1800})["']/gi)) add(match[1]!, true);
  const urls = Array.from(links.values());
  // A rich-text id alone is not a URL. It is never expanded by guessing domains or file extensions.
  let unresolved = 0;
  for (const token of tokens) {
    if (!links.has(token)) unresolved++;
  }
  const unavailable = Math.max(source.hasMedia && !urls.length ? 1 : 0,
    Math.max(unresolved, unsupported.size) + Math.max(0, urls.length - MAX_IMAGES));
  return {urls: urls.slice(0, MAX_IMAGES), unavailable};
}

export type Credential = 'google_synthid' | 'ai_created' | 'ai_composite' | 'google_ai_parent';
export type Finding = {
  schema: 1;
  pixel: Pixel | null;
  records: Credential[];
  recordStatus: 'trusted' | 'absent' | 'unverified' | 'error';
};
export type Evidence = Credential | 'possible_synthid';
export const labels: Record<Evidence, string> = {
  google_synthid: 'Google signed a record of applying SynthID',
  google_ai_parent: 'Google’s signed history identifies an AI-generated source with SynthID applied',
  ai_created: 'Signed record declares AI generation',
  ai_composite: 'Signed record declares AI content in a composite',
  possible_synthid: 'Possible SynthID pattern in pixels'
};
export function finding(value: unknown): Finding {
  if (!value || typeof value !== 'object') throw Error('Invalid detector response');
  const r = value as Partial<Finding>;
  if (r.schema !== 1 || (r.pixel !== null && r.pixel !== '0.14' && r.pixel !== '0.50' && r.pixel !== '0.99') ||
      !['trusted', 'absent', 'unverified', 'error'].includes(r.recordStatus ?? '') ||
      !Array.isArray(r.records) || r.records.length > 3 ||
      r.records.some(s => s !== 'google_synthid' && s !== 'ai_created' && s !== 'ai_composite' && s !== 'google_ai_parent') ||
      (r.records.includes('google_ai_parent') && r.records.length !== 1) ||
      new Set(r.records).size !== r.records.length || (r.records.length && r.recordStatus !== 'trusted')) {
    throw Error('Invalid detector response');
  }
  return {schema:1, pixel:r.pixel, records:r.records, recordStatus:r.recordStatus!};
}
export function evidence(report: Finding, gate: Gate): Evidence[] {
  const result: Evidence[] = [...report.records];
  if (gate !== 'signed' && report.pixel !== null && Number(report.pixel) >= Number(gate)) result.push('possible_synthid');
  return result;
}
export type Match = {image: number; reasons: Evidence[]};
export type Summary = {
  id: ItemId; gate: Gate; checked: number; skipped: number;
  invalidRecords: number; matches: Match[];
};
export function summarize(s: Summary): string {
  const title = s.matches.length ? 'Evidence found' :
    (s.checked === 0 ? 'No images checked' : 'No match at this setting');
  const counts = [s.checked + ' checked', s.skipped + ' unavailable'];
  if (s.invalidRecords) counts.push(s.invalidRecords + ' credentials unverified');
  return title + ' · ' + counts.join(' · ');
}
export function detail(s: Summary): string {
  const lines = s.matches.map(m => 'Check ' + m.image + ' · ' + m.reasons.map(k => labels[k]).join('. '));
  const rule = s.gate === 'signed' ? 'Signed records only.' : 'Signed records and two-stage pixel screening at ' + s.gate + '.';
  return [summarize(s), ...lines, rule,
    'A pixel match can be wrong. A signed record describes an operation and may cover only part of an image. Missing evidence cannot establish human authorship.'].join('\n\n');
}
