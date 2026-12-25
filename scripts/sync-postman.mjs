#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const COLLECTION_PATH = path.join(
  ROOT_DIR,
  'postman',
  'coffe-pos.postman_collection.json',
);
const DEFAULT_COLLECTION_UID = '28450991-30df9282-89e4-42d1-a88d-c9e0a35fa50c';

/** Parses key=value lines from a .env file into process.env without overriding existing vars. */
function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    if (!key || process.env[key]) continue;
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

/** Counts total request items recursively inside a Postman collection. */
function countRequests(items) {
  let total = 0;
  for (const item of items) {
    if (Array.isArray(item.item)) {
      total += countRequests(item.item);
    } else if (item.request) {
      total += 1;
    }
  }
  return total;
}

/** Reads and validates the local Postman collection JSON file. */
function loadCollection() {
  if (!existsSync(COLLECTION_PATH)) {
    throw new Error(`Collection file not found: ${COLLECTION_PATH}`);
  }
  const collection = JSON.parse(readFileSync(COLLECTION_PATH, 'utf8'));
  if (!collection?.info?.name || !Array.isArray(collection.item)) {
    throw new Error(
      'Invalid Postman collection JSON: missing info.name or item array.',
    );
  }
  return collection;
}

/** Syncs the local Postman collection to Postman Cloud via the Postman API. */
async function main() {
  const isDryRun = process.argv.includes('--dry-run');

  loadEnvFile(path.join(ROOT_DIR, '.env'));
  loadEnvFile(path.join(ROOT_DIR, 'app', 'api', '.env'));

  const collection = loadCollection();
  const collectionUid =
    process.env.POSTMAN_COLLECTION_UID || DEFAULT_COLLECTION_UID;
  const requestCount = countRequests(collection.item);

  if (isDryRun) {
    console.log(
      `[postman:sync] Dry run OK — "${collection.info.name}" (${requestCount} requests) -> ${collectionUid}`,
    );
    return;
  }

  const apiKey = process.env.POSTMAN_API_KEY;
  if (!apiKey) {
    console.error(
      '[postman:sync] Missing POSTMAN_API_KEY. Set it in your shell, .env, or app/api/.env.',
    );
    process.exit(1);
  }

  const url = `https://api.getpostman.com/collections/${encodeURIComponent(collectionUid)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Key': apiKey,
    },
    body: JSON.stringify({ collection }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(
      `[postman:sync] Sync failed (${res.status} ${res.statusText}): ${body}`,
    );
    process.exit(1);
  }

  const data = await res.json();
  const syncedUid = data?.collection?.uid ?? collectionUid;
  console.log(
    `[postman:sync] Synced "${collection.info.name}" (${requestCount} requests) to Postman collection ${syncedUid}.`,
  );
}

main().catch((err) => {
  console.error(`[postman:sync] ${err.message}`);
  process.exit(1);
});
