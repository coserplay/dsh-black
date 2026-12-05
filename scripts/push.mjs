#!/usr/bin/env node
// Push the worktree through the GitHub Contents API.
// git push over this host's TLS is unreliable (GnuTLS recv error -110), so every
// file is upserted individually and verified by content sha.
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const API = 'https://api.github.com';
const OWNER = process.env.GH_OWNER || 'coserplay';
const REPO = process.env.GH_REPO || 'DSH-black';
const TOKEN = process.env.GH_TOKEN;
const ROOT = process.argv[2] || '.';

const SKIP = [/^\.git$/, /^runs$/, /^node_modules$/, /^app\/build$/, /^app\/\.dart_tool$/, /\.apk$/, /\.aab$/];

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
  try { json = text ? JSON.parse(text) : null; } catch { /* non json */ }
  return { status: res.status, json, text };
}

const sha1 = (buf) => createHash('sha1').update(buf).digest('hex');
const blobSha = (buf) => createHash('sha1')
  .update(`blob ${buf.length}\0`).update(buf).digest('hex');

async function main() {
  if (!TOKEN) throw new Error('GH_TOKEN missing');
  const files = [];
  for await (const rel of walk(ROOT)) files.push(rel);
  files.sort();
  console.log(`files: ${files.length}`);

  let pushed = 0, skipped = 0;
  for (const rel of files) {
    const buf = await readFile(join(ROOT, rel));
    const remote = await gh(`/repos/${OWNER}/${REPO}/contents/${encodeURI(rel)}`);
    const localSha = blobSha(buf);
    if (remote.status === 200 && remote.json?.sha === localSha) { skipped++; continue; }
    const body = {
      message: `sync ${rel}`,
      content: buf.toString('base64'),
      branch: 'main',
    };
    if (remote.status === 200) body.sha = remote.json.sha;
    const out = await gh(`/repos/${OWNER}/${REPO}/contents/${encodeURI(rel)}`, 'PUT', body);
    if (out.status !== 200 && out.status !== 201) {
      throw new Error(`put ${rel} -> ${out.status} ${out.text.slice(0, 300)}`);
    }
    pushed++;
    console.log(`put ${rel} (${buf.length}B)`);
  }
  console.log(`pushed=${pushed} unchanged=${skipped}`);
}

main().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
