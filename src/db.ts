import Database from '@tauri-apps/plugin-sql';

let db: Database | null = null;

async function getDb(): Promise<Database> {
  if (!db) {
    db = await Database.load('sqlite:bible.db');
  }
  return db;
}

// Get translation_id for a given translation code ('kjv' or 'suv')
async function getTranslationId(
  translation: 'kjv' | 'suv'
): Promise<number> {
    const db = await getDb();
    const name = translation === 'kjv' ? 'King James Version' : 'Swahili Bible';
    const result = await db.select<{ id: number }[]>(
    'SELECT id FROM translations WHERE name = $1 LIMIT 1',
    [name]
    );
    if (!result.length) throw new Error(`Translation not found: ${translation}`);
  return result[0].id;
}

// All distinct books in order
export async function getBooks(): Promise<{
  book_name: string;
  swahili_name: string;
  book_number: number;
}[]> {
  const db = await getDb();

  const enBooks = await db.select<{ book_name: string }[]>(
    `SELECT book_name, MIN(id) as first_id
     FROM verses WHERE translation_id = 1
     GROUP BY book_name ORDER BY first_id`
  );

  const swBooks = await db.select<{ book_name: string }[]>(
    `SELECT book_name, MIN(id) as first_id
     FROM verses WHERE translation_id = 2
     GROUP BY book_name ORDER BY first_id`
  );

  return enBooks.map((b, i) => ({
    book_number: i + 1,
    book_name: b.book_name,
    swahili_name: swBooks[i]?.book_name ?? b.book_name,
  }));
}

// All verses for a chapter
export async function getChapter(
  bookName: string,
  chapter: number,
  translation: 'kjv' | 'suv'
): Promise<{ verse: number; text: string }[]> {
  const db = await getDb();
  const tid = await getTranslationId(translation);
  return await db.select<{ verse: number; text: string }[]>(
    `SELECT verse_num as verse, text
     FROM verses
     WHERE translation_id = $1
       AND book_name = $2
       AND chapter_num = $3
     ORDER BY verse_num`,
    [tid, bookName, chapter]
  );
}

// Number of chapters in a book
export async function getChapterCount(
  bookName: string,
  translation: 'kjv' | 'suv' = 'kjv'
): Promise<number> {
  const db = await getDb();
  const tid = await getTranslationId(translation);
  const result = await db.select<{ count: number }[]>(
    `SELECT MAX(chapter_num) as count FROM verses
     WHERE translation_id = $1 AND book_name = $2`,
    [tid, bookName]
  );
  return result[0]?.count ?? 0;
}

// Number of verses in a chapter
export async function getVerseCount(
  bookName: string,
  chapter: number,
  translation: 'kjv' | 'suv' = 'kjv'
): Promise<number> {
  const db = await getDb();
  const tid = await getTranslationId(translation);
  const result = await db.select<{ count: number }[]>(
    `SELECT MAX(verse_num) as count FROM verses
     WHERE translation_id = $1
       AND book_name = $2
       AND chapter_num = $3`,
    [tid, bookName, chapter]
  );
  return result[0]?.count ?? 0;
}

// FTS5 search
export async function searchVerses(
  query: string,
  translation: 'kjv' | 'suv'
): Promise<{
  book_name: string;
  chapter: number;
  verse: number;
  text: string;
}[]> {
  const db = await getDb();
  const name = translation === 'kjv' ? 'King James Version' : 'Swahili Bible';
  const tidResult = await db.select<{ id: number }[]>(
    'SELECT id FROM translations WHERE name = $1 LIMIT 1',
    [name]
  );
  if (!tidResult.length) return [];
  const tid = tidResult[0].id;

  return await db.select(
    `SELECT v.book_name, v.chapter_num as chapter, v.verse_num as verse, v.text
     FROM verses_fts
     JOIN verses v ON verses_fts.rowid = v.id
     WHERE verses_fts MATCH $1 AND v.translation_id = $2
     ORDER BY rank
     LIMIT 50`,
    [query, tid]
  );
}