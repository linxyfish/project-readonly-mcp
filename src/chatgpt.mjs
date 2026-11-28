import { AccessError, MAX_FILE_BYTES, findFiles, normalizeRelative, readText } from './files.mjs';

const string = { type: 'string' };
const identityProperties = { id: string, title: string, url: string };
const identitySchema = { type: 'object', properties: identityProperties, required: ['id', 'title', 'url'], additionalProperties: false };
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const chatgptTools = [
  {
    name: 'search', title: 'Search project documents',
    description: 'Search authorized UTF-8 documents by case-insensitive path or content substring. Returns each document once; bounded to 5000 scanned entries, 16 MiB of text, 5 seconds and 100 results. Use fetch for complete text. Citation URLs identify documents within the authenticated MCP resource; they are not browser document viewers.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', minLength: 1, maxLength: 200 } }, required: ['query'], additionalProperties: false },
    outputSchema: { type: 'object', properties: { results: { type: 'array', items: identitySchema } }, required: ['results'], additionalProperties: false },
    annotations
  },
  {
    name: 'fetch', title: 'Fetch project document',
    description: 'Fetch complete authorized UTF-8 document text (up to 1 MiB) using its grant-bound search result ID. Citation URLs are stable resource identifiers with encoded relative-path fragments, not browser document viewers; no credentials are included.',
    inputSchema: { type: 'object', properties: { id: { type: 'string', minLength: 1, maxLength: 5600 } }, required: ['id'], additionalProperties: false },
    outputSchema: { type: 'object', properties: { ...identityProperties, text: string, metadata: { type: 'object', properties: { path: string, sha256: string, modified_at: string, bytes: { type: 'integer' } }, required: ['path', 'sha256', 'modified_at', 'bytes'], additionalProperties: false } }, required: ['id', 'title', 'text', 'url'], additionalProperties: false },
    annotations
  }
];

// IDs bind a canonical relative path to one grant, never to a bearer token or root.
function documentId(grant, relative) {
  return grant.id + ':' + Buffer.from(relative, 'utf8').toString('base64url');
}
function relativeFromId(grant, id) {
  if (typeof id !== 'string' || id.length > 5600 || !id.startsWith(grant.id + ':')) throw new AccessError('INVALID_DOCUMENT_ID');
  const encoded = id.slice(grant.id.length + 1);
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) throw new AccessError('INVALID_DOCUMENT_ID');
  try {
    const relative = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(encoded, 'base64url'));
    if (relative === '.' || relative === '' || normalizeRelative(relative) !== relative || documentId(grant, relative) !== id) throw new Error();
    return relative;
  } catch { throw new AccessError('INVALID_DOCUMENT_ID'); }
}
function identity(grant, relative, resource) {
  // Fragments never reach the HTTP server: resolving a citation still requires the
  // existing authenticated resource endpoint. No unauthenticated file route exists.
  return { id: documentId(grant, relative), title: relative, url: resource + '#' + encodeURIComponent(relative) };
}
export async function searchDocuments(grant, { query }, resource) {
  if (!query.trim()) return { results: [] };
  const deadline = Date.now() + 5000;
  const { files } = await findFiles(grant, { query: '', limit: 5000 });
  const results = [], seen = new Set(), needle = query.toLowerCase();
  let bytes = 0;
  for (const relative of files) {
    if (Date.now() > deadline || results.length >= 100) break;
    if (seen.has(relative)) continue;
    seen.add(relative);
    let data;
    try { data = await readText(grant, relative); } catch { continue; }
    bytes += data.bytes;
    if (bytes > 16 * MAX_FILE_BYTES) break;
    if (relative.toLowerCase().includes(needle) || data.text.toLowerCase().includes(needle)) results.push(identity(grant, relative, resource));
  }
  return { results };
}
export async function fetchDocument(grant, { id }, resource) {
  const relative = relativeFromId(grant, id);
  const { text, sha256, modified_at, bytes } = await readText(grant, relative);
  return { ...identity(grant, relative, resource), text, metadata: { path: relative, sha256, modified_at, bytes } };
}
