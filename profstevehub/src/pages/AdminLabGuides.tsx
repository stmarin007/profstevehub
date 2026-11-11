import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Upload, Eye, EyeOff, Trash2, RefreshCw, Users, ExternalLink, CheckCircle2, AlertCircle, FileCode, GraduationCap, X } from 'lucide-react';
import { parseLabGuide, type ParsedGuide } from '../lib/labGuide';
import { useAuthStore } from '../store';
import { ALL_SECTIONS } from '../mock-data';
import { labGuidesEnabled } from '../components/LabGuidesList';

/**
 * Admin → Lab Guides (ADDITIVE). Pick a course, then upload/manage that course's guides.
 * Upload an HTML student guide → preview the detected modules → save & publish.
 * Separate from Assignments and Lab Pods. No grading — progress only.
 */

/** Every course except archived ones (new courses appear automatically). */
const COURSES = ALL_SECTIONS
  .filter(s => labGuidesEnabled(s.sectionId))
  .map(s => ({ id: s.sectionId, label: `${s.courseCode} — ${s.title}` }));

interface GuideRow { guideId: string; title: string; subtitle: string; published: boolean; moduleCount: number; modules: { id: string; label: string; num: string }[]; updatedAt: string; hasInstructorVersion?: boolean; instructorUpdatedAt?: string; instructorModuleCount?: number; }
interface ProgressRow { email: string; firstName: string; lastName: string; completed: string[]; updatedAt: string; }

async function post(url: string, body: object) {
  const r = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? `Request failed (${r.status})`);
  return d;
}

export default function AdminLabGuides() {
  const navigate = useNavigate();
  const { instructorView } = useAuthStore();
  const [course, setCourse] = useState<string>(COURSES.some(c => c.id === instructorView) ? instructorView : COURSES[0].id);
  const courseLabel = COURSES.find(c => c.id === course)?.label ?? course;
  const [guides, setGuides] = useState<GuideRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Upload / replace state
  const [parsed, setParsed] = useState<ParsedGuide | null>(null);
  const [fileName, setFileName] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [publish, setPublish] = useState(true);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Progress view
  const [progressFor, setProgressFor] = useState<GuideRow | null>(null);
  const [progress, setProgress] = useState<ProgressRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/instructor/lab-guides?courseId=${course}`, { credentials: 'include' });
      if (r.ok) setGuides((await r.json()).guides ?? []);
    } finally { setLoading(false); }
  }, [course]);
  // Switching course: clear any pending upload/progress view, then load that course's guides
  useEffect(() => { setParsed(null); setReplaceId(null); setProgressFor(null); setGuides([]); setError(''); setSuccess(''); load(); }, [load]);

  async function onFile(file: File | null, forGuide: GuideRow | null = null) {
    setError(''); setSuccess(''); setParsed(null);
    if (!file) return;
    try {
      const text = await file.text();
      const p = parseLabGuide(text);
      if (p.sections.length === 0) { setError('No modules were found in this file.'); return; }
      setParsed(p); setFileName(file.name);
      setTitle(forGuide?.title ?? p.title); setSubtitle(forGuide?.subtitle ?? p.subtitle);
      setPublish(forGuide?.published ?? true);
      setReplaceId(forGuide?.guideId ?? null);
    } catch (e: any) { setError(`Could not read this file: ${e?.message ?? e}`); }
  }

  async function save() {
    if (!parsed) return;
    setSaving(true); setError('');
    try {
      await post('/api/instructor/lab-guides/save', {
        courseId: course, guideId: replaceId ?? undefined, title, subtitle, published: publish,
        content: { css: parsed.css, sections: parsed.sections },
      });
      setSuccess(replaceId ? 'Guide updated. Student progress was kept.' : 'Guide saved.');
      setParsed(null); setReplaceId(null); setFileName('');
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  // ── Instructor version (instructor-only file attached to a guide) ─────────
  const [instrBusy, setInstrBusy] = useState<string | null>(null);
  async function uploadInstructor(g: GuideRow, file: File | null) {
    if (!file) return;
    setError(''); setSuccess('');
    try {
      const p = parseLabGuide(await file.text());
      if (p.sections.length === 0) { setError('No modules were found in this instructor file.'); return; }
      if (!confirm(`Upload "${file.name}" as the INSTRUCTOR version of "${g.title}"?\n\n${p.sections.length} tabs detected. Students will never see this file.`)) return;
      setInstrBusy(g.guideId);
      await post('/api/instructor/lab-guides/save-instructor', { courseId: course, guideId: g.guideId, content: { css: p.css, sections: p.sections } });
      setSuccess(`Instructor version saved for "${g.title}". Open it from the Labs page (instructor view).`);
      await load();
    } catch (e: any) { setError(e?.message ?? 'Upload failed'); }
    finally { setInstrBusy(null); }
  }
  async function removeInstructor(g: GuideRow) {
    if (!confirm(`Remove the instructor version of "${g.title}"? The student guide is not affected.`)) return;
    try { await post('/api/instructor/lab-guides/delete-instructor', { courseId: course, guideId: g.guideId }); await load(); }
    catch (e: any) { setError(e.message); }
  }

  async function togglePublish(g: GuideRow) {
    try { await post('/api/instructor/lab-guides/update', { courseId: course, guideId: g.guideId, published: !g.published }); await load(); }
    catch (e: any) { setError(e.message); }
  }
  async function remove(g: GuideRow) {
    if (!confirm(`Delete "${g.title}" and all student progress for it? This cannot be undone.`)) return;
    try { await post('/api/instructor/lab-guides/delete', { courseId: course, guideId: g.guideId }); if (progressFor?.guideId === g.guideId) setProgressFor(null); await load(); }
    catch (e: any) { setError(e.message); }
  }
  async function openProgress(g: GuideRow) {
    setProgressFor(g); setProgress([]);
    const r = await fetch(`/api/instructor/lab-guides/progress?courseId=${course}&guideId=${g.guideId}`, { credentials: 'include' });
    if (r.ok) setProgress((await r.json()).students ?? []);
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2"><BookOpen className="w-5 h-5 text-sky-400" />Lab Guides</h2>
        <p className="text-sm text-slate-400">Step-by-step guides students read in their course's Labs menu. Not graded — students can mark modules complete.</p>
      </div>

      {/* Course picker */}
      <div className="rounded-2xl border border-slate-700 bg-slate-800 p-4 space-y-2">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">Course</p>
        <div className="flex flex-wrap gap-2">
          {COURSES.map(c => (
            <button key={c.id} onClick={() => setCourse(c.id)} disabled={saving}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${course === c.id ? 'bg-sky-600 border-sky-500 text-white' : 'bg-slate-900/60 border-slate-700 text-slate-400 hover:text-slate-200'}`}>
              {c.label.split(' — ')[0]}<span className="hidden sm:inline font-normal opacity-70"> — {c.label.split(' — ')[1]}</span>
            </button>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">Guides you upload here appear only in <strong className="text-slate-300">{courseLabel}</strong>. Instructor versions are only visible to you (Labs page → instructor view). Archived courses are not listed.</p>
      </div>

      {error && <div className="flex items-start gap-2 text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-2.5"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />{error}</div>}
      {success && <div className="flex items-start gap-2 text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2.5"><CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />{success}</div>}

      {/* Upload */}
      <div className="rounded-2xl border border-slate-700 bg-slate-800 p-5 space-y-4">
        <p className="text-sm font-semibold text-slate-200">{replaceId ? 'Replace guide content' : `Upload a new guide for ${courseLabel.split(' — ')[0]} (.html)`}</p>
        <input key={course} type="file" accept=".html,.htm,text/html" onChange={e => onFile(e.target.files?.[0] ?? null)}
          className="block w-full text-xs text-slate-300 file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-sky-600 file:text-white file:font-semibold hover:file:bg-sky-500" />

        {parsed && (
          <div className="space-y-3">
            <p className="text-xs text-slate-400 flex items-center gap-1.5"><FileCode className="w-3.5 h-3.5" />{fileName} · {parsed.sections.length} tabs detected</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs text-slate-400">Title
                <input value={title} onChange={e => setTitle(e.target.value)} className="mt-1 w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100" />
              </label>
              <label className="text-xs text-slate-400">Subtitle (optional)
                <input value={subtitle} onChange={e => setSubtitle(e.target.value)} className="mt-1 w-full bg-slate-900 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-100" />
              </label>
            </div>
            <div className="rounded-xl bg-slate-900/60 border border-slate-700 p-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 mb-2">Tabs students will see</p>
              <ol className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {parsed.sections.map(s => (
                  <li key={s.id} className="text-xs text-slate-300 flex gap-2"><span className="font-mono text-slate-500 w-6">{s.num || '•'}</span>{s.label}{s.group && <span className="text-slate-600">· {s.group}</span>}</li>
                ))}
              </ol>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={publish} onChange={e => setPublish(e.target.checked)} /> Visible to students
            </label>
            <div className="flex gap-2">
              <button onClick={save} disabled={saving || !title.trim()} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-sm font-semibold">
                <Upload className="w-4 h-4" />{saving ? 'Saving…' : replaceId ? 'Replace content' : 'Save guide'}
              </button>
              <button onClick={() => { setParsed(null); setReplaceId(null); }} className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm">Cancel</button>
            </div>
          </div>
        )}
      </div>

      {/* Guides */}
      <div className="space-y-3">
        {loading ? <p className="text-sm text-slate-500 flex items-center gap-2"><RefreshCw className="w-4 h-4 animate-spin" />Loading…</p>
          : guides.length === 0 ? <p className="text-sm text-slate-500">No guides yet.</p>
          : guides.map(g => (
            <div key={g.guideId} className="rounded-2xl border border-slate-700 bg-slate-800 p-4 flex flex-col md:flex-row md:items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-semibold text-slate-100">{g.title}</p>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${g.published ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10' : 'text-slate-400 border-slate-600'}`}>{g.published ? 'Visible' : 'Hidden'}</span>
                </div>
                <p className="text-xs text-slate-500">{g.moduleCount} tabs · updated {g.updatedAt ? new Date(g.updatedAt).toLocaleString() : '—'}</p>
                <p className="text-xs mt-0.5 flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-purple-300" />
                  {g.hasInstructorVersion
                    ? <span className="text-purple-300">Instructor version · {g.instructorModuleCount} tabs · updated {g.instructorUpdatedAt ? new Date(g.instructorUpdatedAt).toLocaleString() : '—'}</span>
                    : <span className="text-slate-500">No instructor version</span>}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => navigate(`/labs/guide/${g.guideId}?course=${course}`)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs"><ExternalLink className="w-3.5 h-3.5" />Preview</button>
                <button onClick={() => openProgress(g)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs"><Users className="w-3.5 h-3.5" />Progress</button>
                <button onClick={() => togglePublish(g)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs">{g.published ? <><EyeOff className="w-3.5 h-3.5" />Hide</> : <><Eye className="w-3.5 h-3.5" />Show</>}</button>
                <label className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />Replace HTML
                  <input type="file" accept=".html,.htm,text/html" className="hidden" onChange={e => onFile(e.target.files?.[0] ?? null, g)} />
                </label>
                <label className={`flex items-center gap-1.5 px-3 py-2 rounded-lg bg-purple-600/80 hover:bg-purple-500 text-white text-xs font-semibold cursor-pointer ${instrBusy === g.guideId ? 'opacity-50 pointer-events-none' : ''}`}>
                  <GraduationCap className="w-3.5 h-3.5" />{instrBusy === g.guideId ? 'Uploading…' : g.hasInstructorVersion ? 'Replace instructor version' : 'Upload instructor version'}
                  <input type="file" accept=".html,.htm,text/html" className="hidden" onChange={e => { const f = e.target.files?.[0] ?? null; e.target.value = ''; uploadInstructor(g, f); }} />
                </label>
                {g.hasInstructorVersion && (
                  <>
                    <button onClick={() => navigate(`/labs/guide/${g.guideId}?course=${course}&version=instructor`)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-purple-200 text-xs"><ExternalLink className="w-3.5 h-3.5" />Preview instructor</button>
                    <button onClick={() => removeInstructor(g)} className="p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10" title="Remove instructor version"><X className="w-4 h-4" /></button>
                  </>
                )}
                <button onClick={() => remove(g)} className="p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10" title="Delete guide"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
      </div>

      {/* Progress */}
      {progressFor && (
        <div className="rounded-2xl border border-slate-700 bg-slate-800 overflow-hidden">
          <div className="flex items-center gap-3 px-5 py-3 border-b border-slate-700">
            <p className="font-semibold text-slate-100 flex-1">Progress — {progressFor.title}</p>
            <button onClick={() => setProgressFor(null)} className="text-xs text-slate-400 hover:text-slate-200">Close</button>
          </div>
          {progress.length === 0 ? <p className="text-sm text-slate-500 p-5">No enrolled students yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-900/50 text-slate-400">
                  <tr>
                    <th className="text-left px-4 py-2 sticky left-0 bg-slate-900 min-w-[160px]">Student</th>
                    <th className="px-3 py-2">Done</th>
                    {progressFor.modules.map(m => <th key={m.id} className="px-2 py-2 font-mono" title={m.label}>{m.num || '•'}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/60">
                  {progress.map(p => (
                    <tr key={p.email}>
                      <td className="px-4 py-2 sticky left-0 bg-slate-800 text-slate-200">{p.lastName}, {p.firstName}</td>
                      <td className="px-3 py-2 text-center font-bold text-slate-200">{p.completed.length}/{progressFor.moduleCount}</td>
                      {progressFor.modules.map(m => (
                        <td key={m.id} className="px-2 py-2 text-center">{p.completed.includes(m.id) ? <CheckCircle2 className="w-4 h-4 text-emerald-400 inline" /> : <span className="text-slate-600">·</span>}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
