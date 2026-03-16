import json
import sqlite3
from pathlib import Path
from typing import Iterable


def iter_kjv_verses(path: Path) -> Iterable[tuple[str, int, int, str]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    for verse in data.get("verses", []):
        yield (
            verse["book_name"],
            int(verse["chapter"]),
            int(verse["verse"]),
            verse["text"].strip(),
        )


def iter_swahili_verses(path: Path) -> Iterable[tuple[str, int, int, str]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    for book in data.get("BIBLEBOOK", []):
        book_name = book["book_name"]
        chapters = book.get("CHAPTER", [])
        if isinstance(chapters, dict):
            chapters = [chapters]
        for chapter in chapters:
            chapter_num = int(chapter["chapter_number"])
            verses = chapter.get("VERSES", [])
            if isinstance(verses, dict):
                verses = [verses]
            for verse in verses:
                yield (
                    book_name,
                    chapter_num,
                    int(verse["verse_number"]),
                    verse["verse_text"].strip(),
                )


def build_database(db_path: Path, kjv_path: Path, swahili_path: Path) -> None:
    if db_path.exists():
        db_path.unlink()

    conn = sqlite3.connect(db_path)
    conn.execute("PRAGMA foreign_keys = ON")
    cur = conn.cursor()

    cur.executescript(
        """
        CREATE TABLE translations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            lang TEXT NOT NULL
        );

        CREATE TABLE verses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            translation_id INTEGER NOT NULL,
            book_name TEXT NOT NULL,
            chapter_num INTEGER NOT NULL,
            verse_num INTEGER NOT NULL,
            text TEXT NOT NULL,
            FOREIGN KEY (translation_id) REFERENCES translations(id)
        );

        CREATE INDEX idx_verses_lookup
        ON verses (translation_id, book_name, chapter_num, verse_num);

        CREATE VIRTUAL TABLE verses_fts
        USING fts5(book_name, chapter_num, verse_num, text, content='verses', content_rowid='id');
        """
    )

    cur.execute(
        "INSERT INTO translations (name, lang) VALUES (?, ?)",
        ("King James Version", "English"),
    )
    kjv_id = cur.lastrowid
    cur.execute(
        "INSERT INTO translations (name, lang) VALUES (?, ?)",
        ("Swahili Bible", "Swahili"),
    )
    swahili_id = cur.lastrowid

    kjv_rows = [
        (kjv_id, book, chapter, verse, text)
        for book, chapter, verse, text in iter_kjv_verses(kjv_path)
    ]
    cur.executemany(
        """
        INSERT INTO verses (translation_id, book_name, chapter_num, verse_num, text)
        VALUES (?, ?, ?, ?, ?)
        """,
        kjv_rows,
    )

    swahili_rows = [
        (swahili_id, book, chapter, verse, text)
        for book, chapter, verse, text in iter_swahili_verses(swahili_path)
    ]
    cur.executemany(
        """
        INSERT INTO verses (translation_id, book_name, chapter_num, verse_num, text)
        VALUES (?, ?, ?, ?, ?)
        """,
        swahili_rows,
    )

    cur.execute(
        """
        INSERT INTO verses_fts(rowid, book_name, chapter_num, verse_num, text)
        SELECT id, book_name, chapter_num, verse_num, text FROM verses
        """
    )

    conn.commit()
    conn.close()


if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    build_database(
        db_path=root / "bible.db",
        kjv_path=root / "kjv.json",
        swahili_path=root / "swahili-bible-edition.json",
    )
