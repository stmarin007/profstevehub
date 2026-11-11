import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CheckCircle2, Circle, ChevronLeft, ChevronRight, RefreshCw, Target, AlertCircle, RotateCcw, GraduationCap } from 'lucide-react';
import { useAuthStore } from '../store';
import { GUIDE_SCOPE, sanitizeGuideHtml, wrapGuideTokens, detectGuideTokens, type GuideSection } from '../lib/labGuide';

/**
 * Lab Guide viewer (ADDITIVE) — all active courses.
 * One tab per module, the guide's own scoped styling, copy buttons on code blocks,
 * a manual TARGET_IP / KALI_VM_IP helper, and "Mark module complete". No grading.
 */

interface GuideData { guideId: string; title: string; subtitle: string; css: string; sections: GuideSection[]; completed: string[]; }

/** Adds a header bar with the block label and a Copy button to every <pre> in the container. */
function enhanceCodeBlocks(root: HTMLElement) {
  root.querySelectorAll('pre').forEach(pre => {
    if (pre.parentElement?.classList.contains('code-wrapper')) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'code-wrapper';
    const header = document.createElement('div');
    header.className = 'code-header';
    const lang = document.createElement('span');
    lang.className = 'code-lang';
    lang.textContent = pre.getAttribute('data-lang') || 'Code / Command';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.textContent = 'Copy';
    btn.addEventListener('click', async () => {
      const text = pre.innerText.trim();
      try { await navigator.clipboard.writeText(text); }
      catch {
        const ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta);
      }
      btn.classList.add('copied'); btn.textContent = 'Copied!';
      setTimeout(() => { btn.classList.remove('copied'); btn.textContent = 'Copy'; }, 1800);
    });
    header.appendChild(lang); header.appendChild(btn);
    pre.parentNode?.insertBefore(wrapper, pre);
    wrapper.appendChild(header); wrapper.appendChild(pre);
  });
}

export default function LabGuidePage() {
  const { guideId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, activeSection, instructorView } = useAuthStore();
  const isInstructor = user?.role === 'instructor';
  // Instructors preview via ?course= (from Admin → Lab Guides); students always use their active course
  const courseId = isInstructor
    ? (searchParams.get('course') || (instructorView && instructorView !== 'all' ? instructorView : 'sec-cy1-f26'))
    : (activeSection?.sectionId ?? '');
  // Instructor version: instructors only, loaded from an instructor-only endpoint, no progress tracking
  const instructorMode = isInstructor && searchParams.get('version') === 'instructor';

  const [data, setData] = useState<GuideData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState('');
  const [completed, setCompleted] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const storeKey = `psh-guide-ips-${guideId}`;
  const savedIps = (() => { try { return JSON.parse(localStorage.getItem(storeKey) ?? '{}'); } catch { return {}; } })();
  const [targetIp, setTargetIp] = useState<string>(savedIps.TARGET_IP ?? '');
  const [kaliIp, setKaliIp] = useState<string>(savedIps.KALI_VM_IP ?? '');
  const [applied, setApplied] = useState<{ TARGET_IP: string; KALI_VM_IP: string }>({ TARGET_IP: savedIps.TARGET_IP ?? '', KALI_VM_IP: savedIps.KALI_VM_IP ?? '' });

  const contentRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!courseId || !guideId) return;
    setLoading(true); setError('');
    try {
      const base = instructorMode ? '/api/instructor/lab-guides/instructor-content' : '/api/student/lab-guides/content';
      const r = await fetch(`${base}?courseId=${encodeURIComponent(courseId)}&guideId=${encodeURIComponent(guideId)}`, { credentials: 'include' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? `HTTP ${r.status}`);
      setData(d); setCompleted(d.completed ?? []);
      setActive(prev => prev || (d.sections?.[0]?.id ?? ''));
    } catch (e: any) { setError(e?.message ?? 'Failed to load guide'); }
    finally { setLoading(false); }
  }, [courseId, guideId, instructorMode]);
  useEffect(() => { setActive(''); load(); }, [load]);

  const sections = data?.sections ?? [];
  const idx = Math.max(0, sections.findIndex(s => s.id === active));
  const section = sections[idx];
  const safeHtml = useMemo(() => (section ? wrapGuideTokens(sanitizeGuideHtml(section.html)) : ''), [section]);
  // Which placeholders this guide uses → decides what the IP Helper shows (e.g. no Kali box for ITSY 1371)
  const tokens = useMemo(() => detectGuideTokens(sections), [sections]);

  // After each render of a module: code-block headers, token fill-in, in-guide anchor links
  useEffect(() => {
    const root = contentRef.current;
    if (!root) return;
    enhanceCodeBlocks(root);
    root.querySelectorAll<HTMLElement>('[data-token]').forEach(el => {
      const key = el.getAttribute('data-token') ?? '';
      // POD_SERVER (older ITSY 1371 guides) uses the same value as TARGET_IP
      const value = key === 'KALI_VM_IP' ? applied.KALI_VM_IP : (key === 'TARGET_IP' || key === 'POD_SERVER') ? applied.TARGET_IP : '';
      el.textContent = value?.trim() || key;
    });
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!a) return;
      e.preventDefault();
      const target = (a.getAttribute('href') ?? '').replace(/^#(lg-)?/, '');
      if (sections.some(s => s.id === target)) { setActive(target); window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      root.querySelector(`#lg-${CSS.escape(target)}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
  }, [safeHtml, applied, sections]);

  function applyIps() {
    const next = { TARGET_IP: targetIp.trim(), KALI_VM_IP: kaliIp.trim() };
    setApplied(next);
    localStorage.setItem(storeKey, JSON.stringify(next));
  }
  function resetIps() {
    setTargetIp(''); setKaliIp('');
    setApplied({ TARGET_IP: '', KALI_VM_IP: '' });
    localStorage.removeItem(storeKey);
  }

  async function toggleDone() {
    if (!section || saving) return;
    const done = !completed.includes(section.id);
    setSaving(true);
    setCompleted(c => done ? [...c, section.id] : c.filter(x => x !== section.id));
    try {
      const r = await fetch('/api/student/lab-guides/progress', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, guideId, sectionId: section.id, done }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && Array.isArray(d.completed)) setCompleted(d.completed);
    } finally { setSaving(false); }
  }

  function go(i: number) {
    const s = sections[i];
    if (!s) return;
    setActive(s.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (loading) return <div className="flex items-center justify-center py-24 text-slate-400"><RefreshCw className="w-5 h-5 animate-spin mr-2" />Loading guide…</div>;
  if (error || !data) {
    return (
      <div className="p-6 text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
        <p className="text-sm text-red-300">{error || 'Guide not found'}</p>
        <button onClick={() => navigate('/labs')} className="text-xs text-slate-400 underline">Back to Labs</button>
      </div>
    );
  }

  const pct = sections.length ? Math.round((completed.filter(id => sections.some(s => s.id === id)).length / sections.length) * 100) : 0;
  const isDone = section ? completed.includes(section.id) : false;
  const groups: { group: string; items: GuideSection[] }[] = [];
  sections.forEach(s => {
    const last = groups[groups.length - 1];
    if (last && last.group === s.group) last.items.push(s); else groups.push({ group: s.group, items: [s] });
  });

  return (
    <div className="space-y-4 pb-16">
      {/* Header */}
      <div className="flex items-start gap-3 flex-wrap">
        <button onClick={() => navigate('/labs')} className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800" aria-label="Back to Labs"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2 flex-wrap"><BookOpen className="w-5 h-5 text-sky-400 shrink-0" /><span className="truncate">{data.title}</span>
            {instructorMode && <span className="flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-200 border border-purple-500/50"><GraduationCap className="w-3.5 h-3.5" />Instructor version</span>}
          </h1>
          {data.subtitle && <p className="text-xs text-slate-400 mt-0.5">{data.subtitle}</p>}
        </div>
        {!instructorMode && <div className="min-w-[160px]">
          <div className="flex justify-between text-[11px] text-slate-400 mb-1"><span>Progress</span><span>{pct}%</span></div>
          <div className="h-2 bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all" style={{ width: `${pct}%` }} /></div>
        </div>}
      </div>

      {/* IP helper (manual entry, saved on this device) — adapts to the placeholders this guide uses;
          hidden entirely when the guide has none */}
      {(tokens.target || tokens.kali) && (
      <div className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4 flex flex-col lg:flex-row lg:items-end gap-3">
        <div className="flex items-start gap-2 lg:w-64">
          <Target className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
          {tokens.kali ? (
            <p className="text-xs text-slate-300"><strong className="text-slate-100">IP Helper:</strong> enter your assigned addresses to fill in every <code className="text-sky-300">TARGET_IP</code> and <code className="text-sky-300">KALI_VM_IP</code> in this guide.</p>
          ) : (
            <p className="text-xs text-slate-300"><strong className="text-slate-100">IP Helper:</strong> enter your assigned address to fill in every <code className="text-sky-300">TARGET_IP</code> in this guide.</p>
          )}
        </div>
        <div className={`grid grid-cols-1 ${tokens.kali ? 'sm:grid-cols-2' : ''} gap-2 flex-1`}>
          <label className="text-[11px] text-slate-400">Ubuntu target IP
            <input value={targetIp} onChange={e => setTargetIp(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') applyIps(); }} placeholder="e.g. 10.0.0.25"
              className="mt-1 w-full bg-slate-900 border border-slate-600 focus:border-sky-400 rounded-lg px-3 py-2 text-sm font-mono text-slate-100 outline-none" />
          </label>
          {tokens.kali && (
          <label className="text-[11px] text-slate-400">Kali VM IP
            <input value={kaliIp} onChange={e => setKaliIp(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') applyIps(); }} placeholder="e.g. 10.0.0.15"
              className="mt-1 w-full bg-slate-900 border border-slate-600 focus:border-sky-400 rounded-lg px-3 py-2 text-sm font-mono text-slate-100 outline-none" />
          </label>
          )}
        </div>
        <div className="flex gap-2">
          <button onClick={applyIps} className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold">Apply</button>
          <button onClick={resetIps} className="px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm" title="Reset"><RotateCcw className="w-4 h-4" /></button>
        </div>
      </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4">
        {/* Module list — horizontal on mobile, sidebar on desktop */}
        <nav className="lg:sticky lg:top-4 lg:self-start lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto rounded-2xl border border-slate-700 bg-slate-800/60 p-2">
          <div className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible no-scrollbar">
            {groups.map((g, gi) => (
              <div key={gi} className="contents lg:block">
                {g.group && <p className="hidden lg:block px-2 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{g.group}</p>}
                {g.items.map(s => {
                  const on = s.id === section?.id;
                  const done = completed.includes(s.id);
                  return (
                    <button key={s.id} onClick={() => go(sections.indexOf(s))}
                      className={`shrink-0 lg:w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs transition-colors ${on ? 'bg-sky-500/15 text-sky-200 border border-sky-500/40' : 'text-slate-300 hover:bg-slate-700/60 border border-transparent'}`}>
                      {instructorMode ? null : done ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <Circle className="w-4 h-4 text-slate-600 shrink-0" />}
                      {s.num && <span className="font-mono text-[10px] text-slate-500">{s.num}</span>}
                      <span className="whitespace-nowrap lg:whitespace-normal">{s.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>

        {/* Module content */}
        <div className="min-w-0 space-y-4">
          <style>{data.css}</style>
          <div className={`${GUIDE_SCOPE} rounded-2xl border border-slate-700 overflow-hidden`}>
            <div ref={contentRef} className="lab-guide-body p-4 sm:p-6" dangerouslySetInnerHTML={{ __html: safeHtml }} />
          </div>

          {/* Complete + prev/next */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {!instructorMode && <button onClick={toggleDone} disabled={saving}
              className={`flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold transition-colors ${isDone ? 'bg-emerald-600/20 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-600/30' : 'bg-emerald-600 hover:bg-emerald-500 text-white'}`}>
              <CheckCircle2 className="w-4 h-4" /> {isDone ? 'Completed — click to undo' : 'Mark module complete'}
            </button>}
            <div className="flex gap-2 sm:ml-auto">
              <button onClick={() => go(idx - 1)} disabled={idx === 0} className="flex items-center gap-1 px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 text-sm disabled:opacity-30"><ChevronLeft className="w-4 h-4" />Previous</button>
              <button onClick={() => go(idx + 1)} disabled={idx >= sections.length - 1} className="flex items-center gap-1 px-3 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 text-sm disabled:opacity-30">Next<ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
