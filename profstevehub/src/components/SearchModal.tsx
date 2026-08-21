import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X, ArrowRight, Command } from 'lucide-react';
import { search, type SearchResult } from '../lib/search';

interface Props {
  open: boolean;
  onClose: () => void;
}

function highlight(text: string, query: string) {
  if (!query || query.length < 2) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-blue-500/30 text-blue-200 rounded px-0.5 not-italic font-semibold">
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}

// Group results by category
function groupResults(results: SearchResult[]) {
  const groups: Record<string, SearchResult[]> = {};
  for (const r of results) {
    if (!groups[r.category]) groups[r.category] = [];
    groups[r.category].push(r);
  }
  return groups;
}

const SUGGESTIONS = [
  { label: 'Extra Points', query: 'points' },
  { label: 'This week', query: 'this week' },
  { label: 'Module 2', query: 'reconnaissance' },
  { label: 'Lab environments', query: 'lab' },
  { label: 'Submit assignment', query: 'submit' },
  { label: 'Elite Defender', query: 'elite defender' },
];

export default function SearchModal({ open, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  // Run search on query change
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) { setResults([]); return; }
    setResults(search(trimmed));
    setActiveIdx(0);
  }, [query]);

  // Focus input on open
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setQuery('');
      setResults([]);
    }
  }, [open]);

  const navigateTo = useCallback((route: string) => {
    navigate(route);
    onClose();
    setQuery('');
  }, [navigate, onClose]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx((i) => Math.min(i + 1, results.length - 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx((i) => Math.max(i - 1, 0)); }
      if (e.key === 'Enter' && results[activeIdx]) navigateTo(results[activeIdx].route);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, results, activeIdx, navigateTo, onClose]);

  if (!open) return null;

  const groups = groupResults(results);
  let flatIdx = 0;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative w-full max-w-xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">

        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-700">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anything — schedule, modules, points, labs…"
            className="flex-1 bg-transparent text-slate-100 placeholder-slate-500 text-sm outline-none"
          />
          {query && (
            <button onClick={() => setQuery('')} className="text-slate-500 hover:text-slate-300">
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:flex items-center gap-1 text-xs text-slate-500 bg-slate-800 border border-slate-700 px-1.5 py-0.5 rounded">
            esc
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto">
          {query.length < 2 ? (
            /* Suggestions */
            <div className="p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Try searching for…</p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s.query}
                    onClick={() => setQuery(s.query)}
                    className="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition-colors"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          ) : results.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-slate-400 text-sm">No results for <span className="text-slate-200 font-medium">"{query}"</span></p>
              <p className="text-slate-600 text-xs mt-1">Try different keywords</p>
            </div>
          ) : (
            <div className="py-2">
              {Object.entries(groups).map(([category, items]) => (
                <div key={category}>
                  <div className="px-4 py-1.5">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{category}</p>
                  </div>
                  {items.map((result) => {
                    const isCurrent = flatIdx === activeIdx;
                    const currentFlatIdx = flatIdx;
                    flatIdx++;
                    return (
                      <button
                        key={result.id}
                        onClick={() => navigateTo(result.route)}
                        onMouseEnter={() => setActiveIdx(currentFlatIdx)}
                        className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors ${
                          isCurrent ? 'bg-blue-600/20' : 'hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-slate-100 truncate">
                            {highlight(result.title, query)}
                          </p>
                          <p className="text-xs text-slate-400 mt-0.5 truncate">
                            {highlight(result.preview, query)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 mt-0.5">
                          <span className={`text-xs font-medium px-1.5 py-0.5 rounded-full border ${result.categoryColor}`}>
                            {result.category}
                          </span>
                          {isCurrent && <ArrowRight className="w-3.5 h-3.5 text-blue-400" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-800 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1"><kbd className="bg-slate-800 border border-slate-700 px-1 rounded text-slate-500">↑</kbd><kbd className="bg-slate-800 border border-slate-700 px-1 rounded text-slate-500">↓</kbd> Navigate</span>
            <span><kbd className="bg-slate-800 border border-slate-700 px-1 rounded text-slate-500">↵</kbd> Open</span>
          </div>
          <div className="flex items-center gap-1 text-slate-600">
            <Command className="w-3 h-3" />
            <span>K</span>
          </div>
        </div>
      </div>
    </div>
  );
}
