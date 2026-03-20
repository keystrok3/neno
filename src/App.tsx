import { getCurrentWindow } from '@tauri-apps/api/window';
import { useState, useEffect, useRef, useCallback } from 'react';
import { getBooks, getChapter, getChapterCount, getVerseCount, searchVerses } from './db';
import './App.css';

type Screen = 'selector' | 'reader' | 'search';
type Translation = 'kjv' | 'suv';
type HighlightColor = 'red' | 'brown' | 'green' | 'clear';


interface Book {
  book_number: number;
  book_name: string;
  swahili_name: string;
}

interface Verse {
  verse: number;
  text: string;
}

function stripMarkers(text: string): string {
  return text.replace(/¶\s*/g, '').replace(/\[([^\]]+)\]/g, '$1').trim();
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('selector');

  // Selector state
  const [books, setBooks] = useState<Book[]>([]);
  const [selTab, setSelTab] = useState<'book' | 'chapter' | 'verse'>('book');
  const [selBook, setSelBook] = useState<Book | null>(null);
  const [selChapter, setSelChapter] = useState<number | null>(null);
  const [selVerse, setSelVerse] = useState<number | null>(null);
  const [chapterCount, setChapterCount] = useState(0);
  const [verseCount, setVerseCount] = useState(0);

  // Reader state
  const [readerBook, setReaderBook] = useState<Book | null>(null);
  const [readerChapter, setReaderChapter] = useState(1);
  const [readerChapterCount, setReaderChapterCount] = useState(1);
  const [verses, setVerses] = useState<Verse[]>([]);
  const [targetVerse, setTargetVerse] = useState<number | null>(null);
  const [highlights, setHighlights] = useState<Record<string, HighlightColor>>({});
  const [fontSize, setFontSize] = useState(15);
  const [translation, setTranslation] = useState<Translation>('kjv');
  const [activeColor, setActiveColor] = useState<HighlightColor>('red');
  const [loading, setLoading] = useState(false);
  const readerBodyRef = useRef<HTMLDivElement>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchLang, setSearchLang] = useState<Translation>('kjv');
  const [searching, setSearching] = useState(false);
  const searchTimerRef = useRef<any>(null);

  // Load books on mount
  useEffect(() => {
    getBooks().then(setBooks);
  }, []);

  // Load chapter count when book selected in selector
  useEffect(() => {
    if (selBook) {
      getChapterCount(selBook.book_name).then(setChapterCount);
    }
  }, [selBook]);

  // Load verse count when chapter selected in selector
  useEffect(() => {
    if (selBook && selChapter) {
      getVerseCount(selBook.book_name, selChapter).then(setVerseCount);
    }
  }, [selBook, selChapter]);

  // Update window title with current location
  useEffect(() => {
    const appWindow = getCurrentWindow();
    if (screen === 'reader' && readerBook) {
      appWindow.setTitle(`${readerBook.book_name} ${readerChapter} — Neno`);
    } else {
      appWindow.setTitle('Neno');
    }
  }, [screen, readerBook, readerChapter]);

  // Load reader chapter
  const loadChapter = useCallback(async (
    book: Book,
    chapter: number,
    trans: Translation
  ) => {
    setLoading(true);
    const bookName = trans === 'kjv' ? book.book_name : book.swahili_name;
    const data = await getChapter(bookName, chapter, trans);
    const chCount = await getChapterCount(book.book_name);
    setVerses(data.map(v => ({ ...v, text: stripMarkers(v.text) })));
    setReaderChapterCount(chCount);
    setLoading(false);
  }, []);

  // Reload when reader book/chapter/translation changes
  useEffect(() => {
    if (readerBook) loadChapter(readerBook, readerChapter, translation);
  }, [readerBook, readerChapter, translation]);

  function handleSearchInput(q: string) {
  setSearchQuery(q);
  clearTimeout(searchTimerRef.current);
  if (q.trim().length < 2) {
    setSearchResults([]);
    return;
  }
  searchTimerRef.current = setTimeout(async () => {
    setSearching(true);
    try {
      const results = await searchVerses(q.trim(), searchLang);
      setSearchResults(results.map(r => ({
        ...r,
        text: stripMarkers(r.text)
      })));
    } catch (e) {
      console.error(e);
    }
    setSearching(false);
  }, 400);
}

  function handleSearchLang(lang: Translation) {
    setSearchLang(lang);
    setSearchResults([]);
    setSearchQuery('');
  }

  function openSearchResult(result: any) {
    const book = books.find(b =>
      b.book_name === result.book_name ||
      b.swahili_name === result.book_name
    );
    if (!book) return;
    setReaderBook(book);
    setReaderChapter(result.chapter);
    setTargetVerse(result.verse);
    setTranslation(searchLang);
    setScreen('reader');
  }

  function highlightMatch(text: string, query: string): string {
    if (!query.trim()) return text;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return text.replace(new RegExp(`(${escaped})`, 'gi'), '<mark>$1</mark>');
  }

  // Scroll to target verse after render
  useEffect(() => {
    if (targetVerse && readerBodyRef.current) {
      setTimeout(() => {
        const el = document.getElementById('v' + targetVerse);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('target-verse');
          setTimeout(() => el.classList.remove('target-verse'), 1000);
        }
        setTargetVerse(null);
      }, 100);
    }
  }, [verses, targetVerse]);

  function goToReader() {
    if (!selBook || !selChapter || !selVerse) return;
    setReaderBook(selBook);
    setReaderChapter(selChapter);
    setTargetVerse(selVerse);
    setScreen('reader');
  }

  function changePage(dir: number) {
    if (!readerBook) return;
    let newChapter = readerChapter + dir;
    let newBook = readerBook;

    if (newChapter < 1) {
      const idx = books.findIndex(b => b.book_number === readerBook.book_number);
      if (idx <= 0) return;
      newBook = books[idx - 1];
      getChapterCount(newBook.book_name).then(count => {
        setReaderBook(newBook);
        setReaderChapter(count);
      });
      return;
    }
    if (newChapter > readerChapterCount) {
      const idx = books.findIndex(b => b.book_number === readerBook.book_number);
      if (idx >= books.length - 1) return;
      newBook = books[idx + 1];
      setReaderBook(newBook);
      setReaderChapter(1);
      return;
    }
    setReaderChapter(newChapter);
  }

  function toggleHighlight(verseNum: number) {
    if (!readerBook) return;
    const key = `${readerBook.book_number}_${readerChapter}_${verseNum}`;
    setHighlights(prev => {
      const next = { ...prev };
      if (activeColor === 'clear') {
        delete next[key];
      } else if (next[key] === activeColor) {
        delete next[key];
      } else {
        next[key] = activeColor;
      }
      return next;
    });
  }

async function launchProjector() {
  if (!readerBook || !verses.length) return;
  // Find highlighted verses in the current chapter
  const chapterHighlights = Object.entries(highlights)
    .filter(([key]) => key.startsWith(`${readerBook.book_number}_${readerChapter}_`))
    .map(([key]) => parseInt(key.split('_')[2]))
    .sort((a, b) => a - b);

  // Start from the first highlighted verse, or verse 1 if none highlighted
  const startVerse = chapterHighlights.length > 0
    ? chapterHighlights[0]
    : verses[0].verse;
  const book = translation === 'kjv' ? readerBook.book_name : readerBook.swahili_name;

  const params = new URLSearchParams({
    book,
    ch: String(readerChapter),
    verse: String(startVerse),
    verses: encodeURIComponent(JSON.stringify(verses)),
  });

  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow');

  const projector = new WebviewWindow('projector', {
    url: `projector.html?${params.toString()}`,
    title: 'Projector',
    fullscreen: true,
    alwaysOnTop: true,
    focus: true,
  });

  projector.once('tauri://error', (e: any) => {
    console.error('Projector window error:', e);
  });
}
  // ── SELECTOR RENDER ──
  const renderSelector = () => (
    <>
      <div className="navbar">
        <span className="nav-logo">Neno</span>
        <span className="nav-loc">
          {selBook ? selBook.book_name : '— select a passage'}
          {selChapter ? ` ${selChapter}` : ''}
          {selVerse ? `:${selVerse}` : ''}
        </span>
        <button
          className="nav-btn"
          style={{ marginLeft: 'auto' }}
          onClick={() => setScreen('search')}
        >
          ⌕ Search
        </button>
        {selBook && selChapter && selVerse && (
          <button className="nav-btn accent" onClick={goToReader}>
            Open reader →
          </button>
        )}
      </div>

      <div className="sel-tabs">
        {(['book', 'chapter', 'verse'] as const).map(tab => (
          <div
            key={tab}
            className={`sel-tab ${selTab === tab ? 'active' : ''} ${
              (tab === 'chapter' && selBook) ||
              (tab === 'verse' && selChapter) ||
              (tab === 'book' && selBook) ? 'done' : ''
            } ${selTab === tab ? 'active' : ''}`}
            onClick={() => {
              if (tab === 'chapter' && !selBook) return;
              if (tab === 'verse' && !selChapter) return;
              setSelTab(tab);
            }}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
            {tab === 'book' && selBook ? ' ✓' : ''}
            {tab === 'chapter' && selChapter ? ' ✓' : ''}
            {tab === 'verse' && selVerse ? ' ✓' : ''}
          </div>
        ))}
      </div>

      <div className="sel-body">
        {selTab === 'book' && (
          <>
            <div className="book-section-label">Old Testament</div>
            {books.slice(0, 39).map(b => (
              <div
                key={b.book_number}
                className={`book-item ${selBook?.book_number === b.book_number ? 'selected' : ''}`}
                onClick={() => {
                  setSelBook(b);
                  setSelChapter(null);
                  setSelVerse(null);
                  setSelTab('chapter');
                }}
              >
                <span>{b.book_name}</span>
                <span style={{ fontSize: 11, color: 'var(--text3)' }}>{b.swahili_name}</span>
              </div>
            ))}
            <div className="book-section-label">New Testament</div>
            {books.slice(39).map(b => (
              <div
                key={b.book_number}
                className={`book-item ${selBook?.book_number === b.book_number ? 'selected' : ''}`}
                onClick={() => {
                  setSelBook(b);
                  setSelChapter(null);
                  setSelVerse(null);
                  setSelTab('chapter');
                }}
              >
                <span>{b.book_name}</span>
                <span style={{ fontSize: 11, color: 'var(--text3)' }}>{b.swahili_name}</span>
              </div>
            ))}
          </>
        )}

        {selTab === 'chapter' && selBook && (
          <>
            <p className="sel-hint">Select a chapter in {selBook.book_name}</p>
            <div className="grid">
              {Array.from({ length: chapterCount }, (_, i) => i + 1).map(n => (
                <div
                  key={n}
                  className={`gcell ${selChapter === n ? 'selected' : ''}`}
                  onClick={() => {
                    setSelChapter(n);
                    setSelVerse(null);
                    setSelTab('verse');
                  }}
                >
                  {n}
                </div>
              ))}
            </div>
          </>
        )}

        {selTab === 'verse' && selBook && selChapter && (
          <>
            <p className="sel-hint">Select a verse — {selBook.book_name} {selChapter}</p>
            <div className="grid">
              {Array.from({ length: verseCount }, (_, i) => i + 1).map(n => (
                <div
                  key={n}
                  className={`gcell ${selVerse === n ? 'selected' : ''}`}
                  onClick={() => setSelVerse(n)}
                >
                  {n}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {selBook && selChapter && selVerse && (
        <div className="sel-footer">
          <button className="sel-go" onClick={goToReader}>
            Open in reader
          </button>
        </div>
      )}
    </>
  );

  // ── READER RENDER ──
  const renderReader = () => (
    <>
      <div className="navbar">
        <span className="nav-logo">Neno</span>
        <span className="nav-loc">
          {readerBook?.book_name} {readerChapter}
          {translation === 'suv' ? ' · SW' : ''}
        </span>
        <button
          className="nav-btn"
          style={{ marginLeft: 'auto' }}
          onClick={() => setScreen('search')}
        >
          ⌕ Search
        </button>
        <button
          className="nav-btn"
          style={{ marginLeft: 'auto' }}
          onClick={() => setScreen('selector')}
        >
          ☰ Select
        </button>
      </div>

      <div className="reader-body" ref={readerBodyRef}>
        {loading ? (
          <div className="loading">Loading...</div>
        ) : (
          <>
            <div className="chapter-title">
              {readerBook?.book_name} — Chapter {readerChapter}
            </div>
            {verses.map(v => {
              const key = `${readerBook?.book_number}_${readerChapter}_${v.verse}`;
              const color = highlights[key];
              return (
                <div
                  key={v.verse}
                  id={`v${v.verse}`}
                  className={`verse-row ${color ? `hl-${color}` : ''}`}
                  onClick={() => toggleHighlight(v.verse)}
                >
                  <span className="vnum">{v.verse}</span>
                  <span className="vtext" style={{ fontSize }}>{v.text}</span>
                </div>
              );
            })}
          </>
        )}
      </div>

      <div className="reader-nav">
        <button
          className="rnav-btn"
          disabled={
            readerBook?.book_number === 1 && readerChapter === 1
          }
          onClick={() => changePage(-1)}
        >
          ← Prev
        </button>
        <div className="rnav-sep" />
        <div className="rnav-center">
          <div className="rnav-loc">
            <strong>{readerBook?.book_name} {readerChapter}</strong>
            <span>ch {readerChapter} of {readerChapterCount}</span>
          </div>
        </div>
        <div className="rnav-sep" />
        <div className="font-btn" onClick={() => setFontSize(s => Math.max(11, s - 1))}>A−</div>
        <div className="font-btn" onClick={() => setFontSize(s => Math.min(24, s + 1))}>A+</div>
        <div className="rnav-sep" />
        <div className="lang-toggle">
          <button
            className={`lang-pill ${translation === 'kjv' ? 'active' : ''}`}
            onClick={() => setTranslation('kjv')}
          >EN</button>
          <button
            className={`lang-pill ${translation === 'suv' ? 'active' : ''}`}
            onClick={() => setTranslation('suv')}
          >SW</button>
        </div>
        <div className="rnav-sep" />
        <div className="swatch-wrap">
          {(['red', 'brown', 'green'] as const).map(color => (
            <div
              key={color}
              className={`swatch swatch-${color} ${activeColor === color ? 'active' : ''}`}
              onClick={() => setActiveColor(color)}
            />
          ))}
          <div
            className={`swatch swatch-clear ${activeColor === 'clear' ? 'active' : ''}`}
            onClick={() => setActiveColor('clear')}
          >✕</div>
        </div>
        <div className="rnav-sep" />
        <button
          className="rnav-btn"
          disabled={
            readerBook?.book_number === books.length &&
            readerChapter === readerChapterCount
          }
          onClick={() => changePage(1)}
        >
          Next →
        </button>
        <div className="rnav-sep" />
        <button className="proj-launch" onClick={launchProjector}>
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="1" y="3" width="14" height="9" rx="1.5"/>
            <line x1="8" y1="12" x2="8" y2="15"/>
            <line x1="5" y1="15" x2="11" y2="15"/>
          </svg>
          Project
        </button>
      </div>
    </>
  );

  const renderSearch = () => (
    <div className="search-screen">
      <div className="navbar">
        <span className="nav-logo">Neno</span>
        <button
          className="nav-btn"
          style={{ marginLeft: 'auto' }}
          onClick={() => setScreen('selector')}
        >
          ← Back
        </button>
      </div>

      <div className="search-bar-wrap">
        <input
          className="search-input"
          placeholder={searchLang === 'kjv' ? 'Search English (KJV)...' : 'Tafuta Kiswahili (SUV)...'}
          value={searchQuery}
          onChange={e => handleSearchInput(e.target.value)}
          autoFocus
        />
        <div className="search-lang-toggle">
          <button
            className={`search-lang-pill ${searchLang === 'kjv' ? 'active' : ''}`}
            onClick={() => handleSearchLang('kjv')}
          >EN</button>
          <button
            className={`search-lang-pill ${searchLang === 'suv' ? 'active' : ''}`}
            onClick={() => handleSearchLang('suv')}
          >SW</button>
        </div>
      </div>

      {searchResults.length > 0 && (
        <div className="search-count">
          {searchResults.length} result{searchResults.length !== 1 ? 's' : ''}
          {searchResults.length === 50 ? ' (showing top 50)' : ''}
        </div>
      )}

      <div className="search-results">
        {searching && (
          <div className="search-empty">Searching...</div>
        )}
        {!searching && searchQuery.length >= 2 && searchResults.length === 0 && (
          <div className="search-empty">No results for "{searchQuery}"</div>
        )}
        {!searching && searchQuery.length < 2 && (
          <div className="search-empty">Type at least 2 characters to search</div>
        )}
        {!searching && searchResults.map((r, i) => (
          <div
            key={i}
            className="search-result-item"
            onClick={() => openSearchResult(r)}
          >
            <div className="search-result-ref">
              {r.book_name} {r.chapter}:{r.verse}
            </div>
            <div
              className="search-result-text"
              dangerouslySetInnerHTML={{
                __html: highlightMatch(r.text, searchQuery)
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {screen === 'selector' && renderSelector()}
      {screen === 'reader' && renderReader()}
      {screen === 'search' && renderSearch()}
    </div>
  );
}