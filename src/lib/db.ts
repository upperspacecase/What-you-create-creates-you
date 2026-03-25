import Database from "better-sqlite3";
import path from "path";

const DB_PATH = path.join(process.cwd(), "reading.db");

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!_db) {
    _db = new Database(DB_PATH);
    _db.pragma("journal_mode = WAL");
    initDb(_db);
  }
  return _db;
}

function initDb(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      title TEXT,
      author TEXT,
      source_url TEXT,
      site_name TEXT,
      category TEXT,
      location TEXT,
      summary TEXT,
      content TEXT,
      notes TEXT,
      tags TEXT,
      word_count INTEGER,
      reading_progress REAL,
      published_date TEXT,
      saved_at TEXT,
      created_at TEXT,
      updated_at TEXT,
      first_opened_at TEXT,
      last_opened_at TEXT,
      image_url TEXT,
      parent_id TEXT
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts USING fts5(
      title,
      author,
      source_url,
      site_name,
      summary,
      content,
      notes,
      tags,
      content=documents,
      content_rowid=rowid
    );

    CREATE TRIGGER IF NOT EXISTS documents_ai AFTER INSERT ON documents BEGIN
      INSERT INTO documents_fts(rowid, title, author, source_url, site_name, summary, content, notes, tags)
      VALUES (new.rowid, new.title, new.author, new.source_url, new.site_name, new.summary, new.content, new.notes, new.tags);
    END;

    CREATE TRIGGER IF NOT EXISTS documents_ad AFTER DELETE ON documents BEGIN
      INSERT INTO documents_fts(documents_fts, rowid, title, author, source_url, site_name, summary, content, notes, tags)
      VALUES ('delete', old.rowid, old.title, old.author, old.source_url, old.site_name, old.summary, old.content, old.notes, old.tags);
    END;

    CREATE TRIGGER IF NOT EXISTS documents_au AFTER UPDATE ON documents BEGIN
      INSERT INTO documents_fts(documents_fts, rowid, title, author, source_url, site_name, summary, content, notes, tags)
      VALUES ('delete', old.rowid, old.title, old.author, old.source_url, old.site_name, old.summary, old.content, old.notes, old.tags);
      INSERT INTO documents_fts(rowid, title, author, source_url, site_name, summary, content, notes, tags)
      VALUES (new.rowid, new.title, new.author, new.source_url, new.site_name, new.summary, new.content, new.notes, new.tags);
    END;
  `);
}

export interface Document {
  id: string;
  title: string | null;
  author: string | null;
  source_url: string | null;
  site_name: string | null;
  category: string | null;
  location: string | null;
  summary: string | null;
  content: string | null;
  notes: string | null;
  tags: string | null;
  word_count: number | null;
  reading_progress: number | null;
  published_date: string | null;
  saved_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  first_opened_at: string | null;
  last_opened_at: string | null;
  image_url: string | null;
  parent_id: string | null;
}

export function search(query: string, category: string, limit: number, offset: number) {
  const db = getDb();

  const selectCols = `d.id, d.title, d.author, d.source_url, d.site_name,
    d.category, d.summary, d.tags, d.word_count,
    d.reading_progress, d.saved_at, d.published_date,
    d.image_url, d.location`;

  if (query) {
    const terms = query.split(/\s+/).filter(Boolean);
    const ftsQuery = terms.map((t) => `"${t.replace(/"/g, '""')}"*`).join(" AND ");

    let sql = `
      SELECT ${selectCols}
      FROM documents d
      JOIN documents_fts fts ON d.rowid = fts.rowid
      WHERE documents_fts MATCH ?
    `;
    const bind: (string | number)[] = [ftsQuery];

    if (category) {
      sql += " AND d.category = ?";
      bind.push(category);
    }

    sql += " ORDER BY rank LIMIT ? OFFSET ?";
    bind.push(limit, offset);

    return db.prepare(sql).all(...bind);
  }

  let sql = `SELECT ${selectCols} FROM documents d WHERE 1=1`;
  const bind: (string | number)[] = [];

  if (category) {
    sql += " AND d.category = ?";
    bind.push(category);
  }

  sql += " ORDER BY d.saved_at DESC LIMIT ? OFFSET ?";
  bind.push(limit, offset);

  return db.prepare(sql).all(...bind);
}

export function getStats() {
  const db = getDb();

  const total = (db.prepare("SELECT COUNT(*) as count FROM documents").get() as { count: number }).count;

  const categories = db
    .prepare("SELECT category, COUNT(*) as count FROM documents WHERE category IS NOT NULL GROUP BY category ORDER BY count DESC")
    .all() as { category: string; count: number }[];

  const locations = db
    .prepare("SELECT location, COUNT(*) as count FROM documents WHERE location IS NOT NULL GROUP BY location ORDER BY count DESC")
    .all() as { location: string; count: number }[];

  return {
    total,
    categories: Object.fromEntries(categories.map((r) => [r.category, r.count])),
    locations: Object.fromEntries(locations.map((r) => [r.location, r.count])),
  };
}

export function getLastUpdated(): string | null {
  const db = getDb();
  const row = db.prepare("SELECT MAX(updated_at) as max_updated FROM documents").get() as { max_updated: string | null };
  return row.max_updated;
}

export function upsertDocument(doc: Record<string, unknown>) {
  const db = getDb();

  let tags = "";
  if (doc.tags) {
    if (typeof doc.tags === "object" && !Array.isArray(doc.tags)) {
      tags = Object.keys(doc.tags as Record<string, unknown>).join(", ");
    } else if (Array.isArray(doc.tags)) {
      tags = doc.tags.map((t: { name?: string }) => t.name || String(t)).join(", ");
    } else {
      tags = String(doc.tags);
    }
  }

  db.prepare(`
    INSERT INTO documents (id, title, author, source_url, site_name, category,
      location, summary, content, notes, tags, word_count, reading_progress,
      published_date, saved_at, created_at, updated_at, first_opened_at,
      last_opened_at, image_url, parent_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title=excluded.title, author=excluded.author, source_url=excluded.source_url,
      site_name=excluded.site_name, category=excluded.category, location=excluded.location,
      summary=excluded.summary, content=excluded.content, notes=excluded.notes,
      tags=excluded.tags, word_count=excluded.word_count,
      reading_progress=excluded.reading_progress, published_date=excluded.published_date,
      saved_at=excluded.saved_at, updated_at=excluded.updated_at,
      first_opened_at=excluded.first_opened_at, last_opened_at=excluded.last_opened_at,
      image_url=excluded.image_url
  `).run(
    doc.id, doc.title, doc.author, doc.source_url, doc.site_name, doc.category,
    doc.location, doc.summary, doc.content, doc.notes, tags, doc.word_count,
    doc.reading_progress, doc.published_date, doc.saved_at, doc.created_at,
    doc.updated_at, doc.first_opened_at, doc.last_opened_at, doc.image_url,
    doc.parent_id,
  );
}
