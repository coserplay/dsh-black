#!/usr/bin/env node
// Push the worktree to GitHub in ONE commit via the Git Data API.
// Per-file Contents-API pushes create one commit (and one CI run) per file; the
// tree API keeps history and CI usage sane. git push over this host's TLS is
// unreliable (GnuTLS recv error -110), so the API is the transport.
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const API = 'https://api.github.com';
const OWNER = process.env.GH_OWNER || 'coserplay';
const REPO = process.env.GH_REPO || 'DSH-black';
const BRANCH = process.env.GH_BRANCH || 'main';
const TOKEN = process.env.GH_TOKEN;
const ROOT = process.argv[2] || '.';
const MESSAGE = process.argv[3] || 'sync worktree';

const SKIP = [/^\.git$/, /^runs$/, /^node_modules$/, /^app\/build$/, /^app\/\.dart_tool$/, /\.apk$/, /\.aab$/];
const MODE = { '.sh': '100755', '.mjs': '100755' };

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    const rel = relative(ROOT, p).split('\\').join('/');
    if (SKIP.some((r) => r.test(rel))) continue;
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield rel;
  }
}

async function gh(path, method = 'GET', body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'dsh-black',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  if (res.status >= 400) throw new Error(`${method} ${path} -> ${res.status} ${text.slice(0, 300)}`);
  return json;
}

async function main() {
  if (!TOKEN) throw new Error('GH_TOKEN missing');
  const files = [];
  for await (const rel of walk(ROOT)) files.push(rel);
  files.sort();

  const ref = await gh(`/repos/${OWNER}/${REPO}/git/ref/heads/${BRANCH}`);
  const parentSha = ref.object.sha;
  const parent = await gh(`/repos/${OWNER}/${REPO}/git/commits/${parentSha}`);
  const baseTree = parent.tree.sha;

  const tree = [];
  for (const rel of files) {
    const buf = await readFile(join(ROOT, rel));
    const blob = await gh(`/repos/${OWNER}/${REPO}/git/blobs`, 'POST', {
      content: buf.toString('base64'),
      encoding: 'base64',
    });
    const ext = rel.slice(rel.lastIndexOf('.'));
    tree.push({ path: rel, mode: MODE[ext] || '100644', type: 'blob', sha: blob.sha });
  }

  const newTree = await gh(`/repos/${OWNER}/${REPO}/git/trees`, 'POST', { base_tree: baseTree, tree });
  const commit = await gh(`/repos/${OWNER}/${REPO}/git/commits`, 'POST', {
    message: MESSAGE,
    tree: newTree.sha,
    parents: [parentSha],
  });
  await gh(`/repos/${OWNER}/${REPO}/git/refs/heads/${BRANCH}`, 'PATCH', { sha: commit.sha, force: false });
  console.log(`commit ${commit.sha} files=${files.length} branch=${BRANCH}`);
}

main().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
