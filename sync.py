#!/usr/bin/env python3
"""Sync all documents from Readwise Reader into a local SQLite database."""

import json
import os
import sqlite3
import sys
import time

import requests

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "reading.db")
API_BASE = "https://readwise.io/api/v3"


def get_token():
    token = os.environ.get("READWISE_TOKEN")
    if not token:
        print("Set READWISE_TOKEN environment variable.")
        print("Get yours at: https://readwise.io/access_token")
        sys.exit(1)
    return token


def init_db(conn):
    conn.executescript("""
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
    """)


def get_last_updated(conn):
    row = conn.execute("SELECT MAX(updated_at) FROM documents").fetchone()
    return row[0] if row[0] else None


def fetch_documents(token, updated_after=None):
    """Fetch all documents from Readwise Reader API with cursor pagination."""
    headers = {"Authorization": f"Token {token}"}
    params = {}
    if updated_after:
        params["updatedAfter"] = updated_after

    all_docs = []
    page = 0
    while True:
        page += 1
        resp = requests.get(f"{API_BASE}/list/", headers=headers, params=params)

        if resp.status_code == 429:
            retry_after = int(resp.headers.get("Retry-After", 60))
            print(f"  Rate limited. Waiting {retry_after}s...")
            time.sleep(retry_after)
            continue

        resp.raise_for_status()
        data = resp.json()
        results = data.get("results", [])
        all_docs.extend(results)
        print(f"  Page {page}: fetched {len(results)} documents ({len(all_docs)} total)")

        cursor = data.get("nextPageCursor")
        if not cursor:
            break
        params["pageCursor"] = cursor

    return all_docs


def upsert_documents(conn, docs):
    """Insert or update documents in the database."""
    count = 0
    for doc in docs:
        # Skip highlights/notes (they have parent_id set)
        if doc.get("parent_id"):
            continue

        tags = ""
        if doc.get("tags"):
            if isinstance(doc["tags"], dict):
                tags = ", ".join(doc["tags"].keys())
            elif isinstance(doc["tags"], list):
                tags = ", ".join(str(t.get("name", t)) for t in doc["tags"])
            else:
                tags = str(doc["tags"])

        conn.execute("""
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
        """, (
            doc.get("id"), doc.get("title"), doc.get("author"), doc.get("source_url"),
            doc.get("site_name"), doc.get("category"), doc.get("location"),
            doc.get("summary"), doc.get("content"), doc.get("notes"), tags,
            doc.get("word_count"), doc.get("reading_progress"), doc.get("published_date"),
            doc.get("saved_at"), doc.get("created_at"), doc.get("updated_at"),
            doc.get("first_opened_at"), doc.get("last_opened_at"), doc.get("image_url"),
            doc.get("parent_id"),
        ))
        count += 1

    conn.commit()
    return count


def main():
    token = get_token()
    conn = sqlite3.connect(DB_PATH)
    init_db(conn)

    last_updated = get_last_updated(conn)
    if last_updated:
        print(f"Incremental sync (documents updated after {last_updated})")
    else:
        print("Full sync (first run)")

    print("Fetching from Readwise Reader...")
    docs = fetch_documents(token, updated_after=last_updated)
    print(f"Fetched {len(docs)} documents total")

    count = upsert_documents(conn, docs)
    print(f"Saved {count} documents to {DB_PATH}")

    total = conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
    print(f"Database now has {total} documents")

    conn.close()


if __name__ == "__main__":
    main()
