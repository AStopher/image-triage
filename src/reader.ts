import { imageUrl, isItem, type ItemId } from './core.ts';
import type { Current, Hints } from './engine.ts';

type Target = {
  id: string; subredditId: string; authorId?: string; removed: boolean; spam: boolean;
  body?: string; permalink: string; approved?:boolean; bannedAtUtc?:number; distinguishedBy?:string; locked?:boolean; archived?:boolean;
};
type PostData = Target & {
  url: string; nsfw: boolean; quarantined: boolean; removedByCategory?: string; crosspostParentId?: string;
  bodyHtml?: string; gallery: { status: number; url: string }[];
};
export interface ReadApi {
  getCurrentSubreddit(): Promise<{id:string; type:string; nsfw:boolean}>;
  getPostById(id: `t3_${string}`): Promise<PostData>;
  getCommentById(id: `t1_${string}`): Promise<Target & { postId: `t3_${string}` }>;
}
function visible(target: Target, sub: string, id: string) {
  return target.id === id && target.subredditId === sub && !!target.authorId && !target.removed && !target.bannedAtUtc && !target.spam &&
    target.body !== '[deleted]' && target.body !== '[removed]';
}
function actionable(target:Target) {
  return target.approved===false && !target.distinguishedBy && !target.locked && !target.archived;
}
function safePost(post: PostData, sub: string, id: string) {
  return visible(post, sub, id) && !post.nsfw && !post.quarantined && !post.removedByCategory && !post.crosspostParentId;
}

export function allowedCommunity(community:Awaited<ReturnType<ReadApi['getCurrentSubreddit']>>, sub:string, includePrivate:boolean) {
  return community.id === sub && community.nsfw === false &&
    (['public','restricted'].includes(community.type) || (includePrivate && community.type === 'private'));
}
export async function loadCurrent(api: ReadApi, sub: string, id: ItemId, includePrivate: boolean): Promise<Current | undefined> {
  if (!allowedCommunity(await api.getCurrentSubreddit(),sub,includePrivate)) return;
  if (isComment(id)) {
    const c = await api.getCommentById(id);
    if (!visible(c,sub,id) || !/^t3_[a-z0-9]{1,18}$/.test(c.postId)) return;
    const parent = await api.getPostById(c.postId);
    if (!safePost(parent,sub,c.postId)) return;
    return {source:{body:c.body}, permalink:c.permalink, authorId:c.authorId, actionable:actionable(c)&&!parent.locked&&!parent.archived};
  }
  const post = await api.getPostById(id);
  if (!safePost(post,sub,id)) return;
  return {source:{url:post.url, body:post.body, html:post.bodyHtml,
    gallery:post.gallery.map(img => img.status === 1 ? img.url : ''), hasMedia:!!post.gallery.length}, permalink:post.permalink,authorId:post.authorId,actionable:actionable(post)};
}

export function isComment(id: ItemId): id is `t1_${string}` {return id.startsWith('t1_');}
export function itemLink(path: string, name: string, id: ItemId): string | undefined {
  const m = /^\/r\/([a-z0-9_]+)\/comments\/([a-z0-9]+)(?:\/[^/?#\\\s]*)?(?:\/([a-z0-9]+))?\/?$/i.exec(path);
  if (!m || m[1]!.toLowerCase() !== name.toLowerCase() ||
      (isComment(id) ? 't1_' + m[3] !== id : 't3_' + m[2] !== id || m[3])) return;
  // Build a fresh Reddit link using only validated identifiers.
  return 'https://www.reddit.com/r/' + name + '/comments/' + m[2] + '/_/' + (m[3] ? m[3] + '/' : '');
}
type EventItem = {
  id?: string; subredditId?: string; deleted?: boolean; spam?: boolean; nsfw?: boolean; isPromoted?: boolean;
  crosspostParentId?: string; mediaUrls?: string[]; hasMedia?: boolean; isGallery?: boolean; isImage?: boolean;
  galleryImages?: string[]; body?: string; selftext?: string; url?: string;
};
export type Event = {
  post?: EventItem; comment?: EventItem; commentId?: string; postId?: string; isNsfw?: boolean;
  subreddit?: { id?: string; nsfw?: boolean; quarantined?: boolean; spam?: boolean };
};
type Instruction = {id: ItemId; action:'purge'} | {id: ItemId; action:'edit' | 'create'; hints: Hints};
function normalize(s: unknown, prefix: string) {
  return typeof s === 'string' && /^[a-z0-9]{1,18}$/.test(s) ? prefix + s : s;
}
export function instruction(path: string, e: Event, sub: string): Instruction | undefined {
  if (!/^(?:post-(?:create|update|delete|nsfw)|comment-(?:create|update|delete))$/.test(path)) return;
  const comment = path.startsWith('comment-');
  const target = comment ? e.comment : e.post;
  const deleted = path.endsWith('delete');
  const id = normalize(deleted ? (comment ? e.commentId : e.postId) : target?.id, comment ? 't1_' : 't3_');
  if (!isItem(id) || isComment(id) !== comment ||
      [e.subreddit?.id, target?.subredditId, e.post?.subredditId].some(s => s && normalize(s, 't5_') !== sub)) return;
  if (deleted || path === 'post-nsfw' || e.isNsfw || e.subreddit?.nsfw || e.subreddit?.spam || e.subreddit?.quarantined ||
      target?.deleted || target?.spam || e.post?.nsfw || e.post?.deleted || e.post?.spam ||
      e.post?.isPromoted || e.post?.crosspostParentId) return {id, action:'purge'};
  if (!target) return;
  const body = (comment ? target.body : target.selftext) ?? '';
  const attachments = [...(target.mediaUrls ?? []), ...(target.galleryImages ?? [])];
  const hasMedia = !!(target.hasMedia || target.isGallery || target.isImage || attachments.length || imageUrl(target.url));
  const edit = path.endsWith('update');
  if (!hasMedia && !body.includes('![')) return edit ? {id, action:'purge'} : undefined;
  return {id, action:edit ? 'edit' : 'create', hints:{body,attachments,hasMedia}};
}
