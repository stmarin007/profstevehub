import { useEffect, useState } from 'react';
import { BookOpen, Code, Lightbulb, Image, List, Tag, RefreshCw, Check } from 'lucide-react';
import { useAuthStore } from '../store';

interface LearnCard {
  cardId: string; courseId: string; title: string; content: string;
  imageUrl: string | null; tag: 'concept' | 'command' | 'tip' | 'procedure' | 'image';
  createdAt: string;
}

const TAG_CONFIG: Record<string, { label: string; icon: any; color: string; bg: string }> = {
  concept:   { label: 'Concept',   icon: Lightbulb, color: 'text-blue-400',   bg: 'bg-blue-500/10 border-blue-500/30'    },
  command:   { label: 'Command',   icon: Code,      color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
  tip:       { label: 'Tip',       icon: Lightbulb, color: 'text-amber-400',  bg: 'bg-amber-500/10 border-amber-500/30'  },
  procedure: { label: 'Procedure', icon: List,      color: 'text-violet-400', bg: 'bg-violet-500/10 border-violet-500/30' },
  image:     { label: 'Reference', icon: Image,     color: 'text-cyan-400',   bg: 'bg-cyan-500/10 border-cyan-500/30'    },
};

function LearnCardItem({ card, reviewed, onToggle }: { card: LearnCard; reviewed: boolean; onToggle: () => void }) {
  const cfg = TAG_CONFIG[card.tag] ?? TAG_CONFIG.concept;
  const Icon = cfg.icon;
  return (
    <div className={`bg-slate-800 border rounded-2xl p-5 transition-all ${reviewed ? 'border-emerald-700/40 opacity-60' : 'border-slate-700 hover:border-slate-600'}`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-semibold ${cfg.bg} ${cfg.color}`}>
            <Icon className="w-3 h-3" /> {cfg.label}
          </span>
          <h3 className="font-bold text-slate-100 text-sm">{card.title}</h3>
        </div>
        <button onClick={onToggle}
          className={`flex-shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
            reviewed ? 'bg-emerald-500 border-emerald-500' : 'border-slate-600 hover:border-emerald-500'}`}>
          {reviewed && <Check className="w-3.5 h-3.5 text-white" />}
        </button>
      </div>

      {card.imageUrl && (
        <img src={card.imageUrl} alt={card.title} className="w-full rounded-xl mb-3 max-h-52 object-cover" />
      )}

      <div className={`text-sm font-mono rounded-xl p-3 whitespace-pre-wrap break-words
        ${card.tag === 'command'
          ? 'bg-slate-900 border border-slate-700 text-emerald-300'
          : 'bg-slate-900/50 text-slate-300'}`}>
        {card.content}
      </div>
    </div>
  );
}

const ALL_TAGS = ['concept', 'command', 'tip', 'procedure', 'image'] as const;

export default function LearnPage() {
  const { activeSection, instructorView, user } = useAuthStore();
  const isInstructor = user?.role === 'instructor';
  const courseId = isInstructor
    ? (instructorView === 'all' ? 'sec-cy1-f26' : instructorView)
    : (activeSection?.sectionId ?? '');

  const [cards, setCards]         = useState<LearnCard[]>([]);
  const [loading, setLoading]     = useState(true);
  const [activeTag, setActiveTag] = useState<string>('all');
  const [reviewed, setReviewed]   = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('learn-reviewed') ?? '[]')); }
    catch { return new Set(); }
  });

  async function load() {
    if (!courseId) { setLoading(false); return; }
    setLoading(true);
    try {
      const r = await fetch(`/api/student/cards?courseId=${courseId}`);
      if (r.ok) { const d = await r.json(); setCards(d.cards ?? []); }
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [courseId]);

  function toggleReviewed(cardId: string) {
    setReviewed(prev => {
      const next = new Set(prev);
      if (next.has(cardId)) next.delete(cardId); else next.add(cardId);
      localStorage.setItem('learn-reviewed', JSON.stringify([...next]));
      return next;
    });
    // Persist to DB
    fetch('/api/student/learn-reviewed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cardId }),
    }).catch(() => {});
  }

  const filtered = activeTag === 'all' ? cards : cards.filter(c => c.tag === activeTag);
  const reviewedCount = cards.filter(c => reviewed.has(c.cardId)).length;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BookOpen className="w-6 h-6 text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Learn</h1>
            <p className="text-slate-400 text-sm">{reviewedCount}/{cards.length} reviewed</p>
          </div>
        </div>
        <button onClick={load} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Progress bar */}
      {cards.length > 0 && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-3">
          <div className="flex justify-between text-xs text-slate-400 mb-1.5">
            <span>Progress</span><span>{reviewedCount}/{cards.length}</span>
          </div>
          <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 rounded-full transition-all"
              style={{ width: `${cards.length ? (reviewedCount / cards.length) * 100 : 0}%` }} />
          </div>
        </div>
      )}

      {/* Tag filter */}
      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setActiveTag('all')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all
            ${activeTag === 'all' ? 'bg-slate-700 border-slate-500 text-slate-100' : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:text-slate-200'}`}>
          <Tag className="w-3 h-3" /> All ({cards.length})
        </button>
        {ALL_TAGS.map(tag => {
          const cfg = TAG_CONFIG[tag]; const Icon = cfg.icon;
          const count = cards.filter(c => c.tag === tag).length;
          if (!count) return null;
          return (
            <button key={tag} onClick={() => setActiveTag(tag)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all
                ${activeTag === tag ? `${cfg.bg} ${cfg.color}` : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:text-slate-200'}`}>
              <Icon className="w-3 h-3" /> {cfg.label} ({count})
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-400 mr-2" />
          <span className="text-slate-400">Loading cards…</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-12 text-center space-y-3">
          <BookOpen className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-slate-400 font-medium">{cards.length === 0 ? 'No cards yet' : 'No cards in this category'}</p>
          <p className="text-slate-600 text-sm">Your instructor will publish quick-reference cards here.</p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-1">
          {filtered.map(card => (
            <LearnCardItem key={card.cardId} card={card} reviewed={reviewed.has(card.cardId)} onToggle={() => toggleReviewed(card.cardId)} />
          ))}
        </div>
      )}
    </div>
  );
}
