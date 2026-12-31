#!/usr/bin/env node
// Puts the playbooks of the Playbook tab in app/src/playbooks/, as
// playbook.lock.json pins them: files of a commit of renju-note/playbook,
// checked against the lock's sha256. Files that are there already need no
// network.
//
//   node scripts/fetch-playbooks.mjs                   # what the lock says
//   node scripts/fetch-playbooks.mjs --update [COMMIT] # move the lock first,
//                                                      # to main by default
//
// PLAYBOOKS=DIR takes the files from that directory (playbooks/ in a clone),
// whatever the lock says of them.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lockFile = path.join(root, "playbook.lock.json");
const dest = path.join(root, "app/src/playbooks");

async function main() {
  const args = process.argv.slice(2);
  const lock = JSON.parse(fs.readFileSync(lockFile, "utf8"));
  if (args[0] === "--update") await update(lock, args[1] ?? "main");
  const local = process.env.PLAYBOOKS;
  fs.mkdirSync(dest, { recursive: true });
  for (const [name, sha] of Object.entries(lock.files)) {
    const file = path.join(dest, name);
    if (local) {
      fs.copyFileSync(path.join(local, name), file);
    } else if (!fs.existsSync(file) || sha256(fs.readFileSync(file)) !== sha) {
      const body = await download(lock, name);
      const got = sha256(body);
      if (got !== sha) throw new Error(`${name}: sha256 ${got}, the lock says ${sha}`);
      fs.writeFileSync(file, body);
    }
  }
  console.log(`fetch-playbooks: ${dest} (${local ?? lock.commit})`);
}

/** Points the lock at `ref` of the repository, with the same files. */
async function update(lock, ref) {
  const url = `https://api.github.com/repos/${lock.repository}/commits/${ref}`;
  lock.commit = JSON.parse(await get(url)).sha;
  for (const name of Object.keys(lock.files)) {
    lock.files[name] = sha256(await download(lock, name));
  }
  fs.writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
}

function download({ repository, commit }, name) {
  return get(
    `https://raw.githubusercontent.com/${repository}/${commit}/playbooks/${name}`,
  );
}

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

main().catch((err) => {
  console.error(`fetch-playbooks: ${err.message}`);
  process.exit(1);
});
