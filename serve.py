#!/usr/bin/env python3
"""Dead simple search server for your reading database."""

import json
import os
import sqlite3
import urllib.parse
from http.server import HTTPServer, SimpleHTTPRequestHandler

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "reading.db")
STATIC_DIR = os.path.dirname(os.path.abspath(__file__))


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC_DIR, **kwargs)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)

        if parsed.path == "/api/search":
            self.handle_search(parsed)
        elif parsed.path == "/api/stats":
            self.handle_stats()
        elif parsed.path == "/" or parsed.path == "/index.html":
            self.path = "/index.html"
            super().do_GET()
        else:
            super().do_GET()

    def handle_search(self, parsed):
        params = urllib.parse.parse_qs(parsed.query)
        query = params.get("q", [""])[0].strip()
        category = params.get("category", [""])[0].strip()
        limit = min(int(params.get("limit", ["50"])[0]), 200)
        offset = int(params.get("offset", ["0"])[0])

        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row

        if query:
            # Escape special FTS characters and add prefix matching
            safe_query = query.replace('"', '""')
            terms = safe_query.split()
            fts_query = " AND ".join(f'"{t}"*' for t in terms if t)

            sql = """
                SELECT d.id, d.title, d.author, d.source_url, d.site_name,
                       d.category, d.summary, d.tags, d.word_count,
                       d.reading_progress, d.saved_at, d.published_date,
                       d.image_url, d.location
                FROM documents d
                JOIN documents_fts fts ON d.rowid = fts.rowid
                WHERE documents_fts MATCH ?
            """
            bind = [fts_query]

            if category:
                sql += " AND d.category = ?"
                bind.append(category)

            sql += " ORDER BY rank LIMIT ? OFFSET ?"
            bind.extend([limit, offset])
        else:
            sql = """
                SELECT id, title, author, source_url, site_name,
                       category, summary, tags, word_count,
                       reading_progress, saved_at, published_date,
                       image_url, location
                FROM documents WHERE 1=1
            """
            bind = []

            if category:
                sql += " AND category = ?"
                bind.append(category)

            sql += " ORDER BY saved_at DESC LIMIT ? OFFSET ?"
            bind.extend([limit, offset])

        try:
            rows = conn.execute(sql, bind).fetchall()
            results = [dict(row) for row in rows]
        except sqlite3.OperationalError:
            results = []

        conn.close()
        self.send_json(results)

    def handle_stats(self):
        conn = sqlite3.connect(DB_PATH)
        stats = {}
        stats["total"] = conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0]

        cats = conn.execute(
            "SELECT category, COUNT(*) as cnt FROM documents GROUP BY category ORDER BY cnt DESC"
        ).fetchall()
        stats["categories"] = {row[0]: row[1] for row in cats if row[0]}

        locs = conn.execute(
            "SELECT location, COUNT(*) as cnt FROM documents GROUP BY location ORDER BY cnt DESC"
        ).fetchall()
        stats["locations"] = {row[0]: row[1] for row in locs if row[0]}

        conn.close()
        self.send_json(stats)

    def send_json(self, data):
        body = json.dumps(data).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", len(body))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        # Quieter logging
        pass


def main():
    port = int(os.environ.get("PORT", 8888))

    if not os.path.exists(DB_PATH):
        print(f"No database found at {DB_PATH}")
        print("Run 'python sync.py' first to fetch your reading data.")
        return

    conn = sqlite3.connect(DB_PATH)
    total = conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0]
    conn.close()

    print(f"Serving {total} documents at http://localhost:{port}")
    HTTPServer(("", port), Handler).serve_forever()


if __name__ == "__main__":
    main()
