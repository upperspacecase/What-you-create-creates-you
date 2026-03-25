import { getLastUpdated, upsertDocument } from "./db";

const API_BASE = "https://readwise.io/api/v3";

interface ReaderDocument {
  id: string;
  parent_id: string | null;
  [key: string]: unknown;
}

export async function syncFromReadwise(
  token: string,
  onProgress?: (msg: string) => void,
): Promise<{ fetched: number; saved: number }> {
  const log = onProgress || console.log;

  const lastUpdated = getLastUpdated();
  if (lastUpdated) {
    log(`Incremental sync (after ${lastUpdated})`);
  } else {
    log("Full sync (first run)");
  }

  const params = new URLSearchParams();
  if (lastUpdated) {
    params.set("updatedAfter", lastUpdated);
  }

  let allDocs: ReaderDocument[] = [];
  let page = 0;

  while (true) {
    page++;
    const url = `${API_BASE}/list/?${params.toString()}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Token ${token}` },
    });

    if (resp.status === 429) {
      const retryAfter = parseInt(resp.headers.get("Retry-After") || "60", 10);
      log(`Rate limited. Waiting ${retryAfter}s...`);
      await new Promise((r) => setTimeout(r, retryAfter * 1000));
      continue;
    }

    if (!resp.ok) {
      throw new Error(`API error: ${resp.status} ${resp.statusText}`);
    }

    const data = await resp.json();
    const results: ReaderDocument[] = data.results || [];
    allDocs = allDocs.concat(results);
    log(`Page ${page}: ${results.length} documents (${allDocs.length} total)`);

    const cursor = data.nextPageCursor;
    if (!cursor) break;
    params.set("pageCursor", cursor);
  }

  let saved = 0;
  for (const doc of allDocs) {
    if (doc.parent_id) continue;
    upsertDocument(doc);
    saved++;
  }

  log(`Done. Fetched ${allDocs.length}, saved ${saved}.`);
  return { fetched: allDocs.length, saved };
}
