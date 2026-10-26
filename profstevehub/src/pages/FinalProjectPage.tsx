import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Briefcase, RefreshCw, Users, BookOpen, FileText, Network,
  PresentationIcon, ClipboardList, Shield, Bot, GraduationCap,
  ChevronDown, ChevronUp, CheckCircle2, Clock3, AlertCircle, Download, FolderOpen, LayoutList,
} from 'lucide-react';
import { useAuthStore } from '../store';
import PresentationSlotCard from '../components/PresentationSlotCard';

// ── Types ─────────────────────────────────────────────────────────────────────
interface ContentSection {
  key: string;
  title: string;
  visibility: string;
  body?: string;
  items?: string[];
  /** Custom-tab layout only: which tab this section belongs to */
  tab?: string;
  ordered?: boolean;
  table?: { columns: string[]; rows: string[][] };
  callout?: string;
}

interface CustomTab { key: string; label: string; }
interface Attachment { fileId: string; label: string; fileName: string; size: number; description: string; }

interface RubricCriterion {
  key: string;
  name: string;
  points: number;
  description?: string;
  fullCredit?: string;
  performanceBands?: { label: string; description: string; points?: number }[];
  group?: string;
  scope?: '' | 'shared' | 'individual';
}

interface Group {
  groupId: string;
  name: string;
  members: { name: string }[];
}

interface Evaluation {
  state: 'published';
  criterionScores: Record<string, { score: number; feedback: string }>;
  overallFeedback: string;
  totalScore: number;
  publishedAt: string;
}

interface ProjectData {
  active: boolean;
  templateKey?: string;
  menuLabel?: string;
  name?: string;
  summary?: string;
  quickFacts?: { label: string; value: string }[];
  studentContent?: ContentSection[];
  rubric?: { totalPoints: number; criteria: RubricCriterion[] };
  groupRules?: { minimumStudents: number; maximumStudents: number };
  tabs?: CustomTab[];
  attachments?: Attachment[];
  group?: Group | null;
  evaluation?: Evaluation | null;
}

// ── Accordion ─────────────────────────────────────────────────────────────────
function Accordion({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-slate-700/50 rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between p-4 text-left text-sm font-semibold text-slate-200 hover:bg-slate-700/30 transition-colors"
        aria-expanded={open}
      >
        <span>{title}</span>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 text-sm text-slate-300 leading-relaxed border-t border-slate-700/50">
          {children}
        </div>
      )}
    </div>
  );
}

// ── SectionCard ────────────────────────────────────────────────────────────────
function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-slate-800/60 border border-slate-700/40 p-5 space-y-3">
      <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
      <div className="text-sm text-slate-300 leading-relaxed space-y-2">{children}</div>
    </div>
  );
}

// ── Render content section from imported JSON ──────────────────────────────────
function ContentBlock({ section }: { section: ContentSection }) {
  const ListTag = section.ordered ? 'ol' : 'ul';
  return (
    <div className="space-y-2">
      {section.body && section.body.split(/\n\s*\n/).map((para, i) => (
        <p key={i} className="text-sm text-slate-300 leading-relaxed">{para}</p>
      ))}
      {section.items && section.items.length > 0 && (
        <ListTag className={`${section.ordered ? 'list-decimal' : 'list-disc'} list-outside pl-5 space-y-1`}>
          {section.items.map((item, i) => (
            <li key={i} className="text-sm text-slate-300 leading-relaxed">{item}</li>
          ))}
        </ListTag>
      )}
      {section.table && section.table.rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-700/50">
          <table className="w-full text-xs">
            <thead className="bg-slate-900/60">
              <tr>{section.table.columns.map((c, i) => <th key={i} className="text-left font-semibold text-slate-300 px-3 py-2">{c}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-700/40">
              {section.table.rows.map((r, i) => (
                <tr key={i}>{r.map((cell, j) => <td key={j} className="px-3 py-2 text-slate-300 align-top">{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {section.callout && (
        <div className="flex items-start gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" /><span>{section.callout}</span>
        </div>
      )}
    </div>
  );
}

const fmtSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);

function FilesCard({ files, courseId }: { files: Attachment[]; courseId: string }) {
  if (files.length === 0) return null;
  return (
    <SectionCard title="Project Files">
      <div className="space-y-2">
        {files.map(f => (
          <a key={f.fileId} href={`/api/student/final-project/file?courseId=${encodeURIComponent(courseId)}&fileId=${encodeURIComponent(f.fileId)}`}
            className="flex items-center gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-700/50 hover:border-indigo-500/50 transition-colors">
            <div className="w-9 h-9 rounded-lg bg-indigo-500/15 flex items-center justify-center shrink-0"><FolderOpen className="w-4 h-4 text-indigo-300" /></div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-100 truncate">{f.label}</p>
              <p className="text-xs text-slate-500 truncate">{f.fileName} · {fmtSize(f.size)}{f.description ? ` · ${f.description}` : ''}</p>
            </div>
            <Download className="w-4 h-4 text-indigo-300 shrink-0" />
          </a>
        ))}
      </div>
    </SectionCard>
  );
}

// ── Score bar ──────────────────────────────────────────────────────────────────
function ScoreBar({ score, max }: { score: number; max: number }) {
  const pct = max > 0 ? Math.min((score / max) * 100, 100) : 0;
  const color = pct >= 90 ? 'bg-emerald-500' : pct >= 75 ? 'bg-blue-500' : pct >= 60 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div className="w-full bg-slate-700/50 rounded-full h-1.5 overflow-hidden">
      <div className={`${color} h-1.5 rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────
export default function FinalProjectPage() {
  const { user, activeSection } = useAuthStore();
  const navigate = useNavigate();
  const courseId = activeSection?.sectionId ?? '';

  const [data, setData] = useState<ProjectData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview');

  const load = useCallback(async () => {
    if (!courseId) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const r = await fetch(`/api/student/final-project?courseId=${courseId}`, { credentials: 'include' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d: ProjectData = await r.json();
      setData(d);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => { load(); }, [load]);

  if (!user) { navigate('/'); return null; }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <RefreshCw className="w-5 h-5 text-slate-400 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center space-y-2">
          <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
          <p className="text-sm text-red-400">{error}</p>
          <button onClick={load} className="text-xs text-slate-400 underline hover:text-slate-200">Retry</button>
        </div>
      </div>
    );
  }

  if (!data?.active) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center space-y-3 max-w-sm">
          <Briefcase className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-slate-400 text-sm">No Final Project has been configured for this course yet.</p>
        </div>
      </div>
    );
  }

  // Build tab list from studentContent sections + fixed tabs
  const FIXED_TABS = [
    { id: 'overview',      label: 'Overview',           icon: BookOpen },
    { id: 'my-group',      label: 'My Group',           icon: Users },
  ];

  const ADDITIONAL_TABS = [
    { id: 'scenario',      label: 'Business Requirements', icon: FileText },
    { id: 'deliverables',  label: 'Required Deliverables', icon: ClipboardList },
    { id: 'topology',      label: 'Logical Topology',      icon: Network },
    { id: 'report',        label: 'Report Guidance',       icon: FileText },
    { id: 'presentation',  label: 'Presentation',          icon: PresentationIcon },
    { id: 'rubric',        label: 'Rubric',                icon: Shield },
    { id: 'ai-use',        label: 'AI Use',                icon: Bot },
    { id: 'grade',         label: 'Grade & Feedback',      icon: GraduationCap },
  ];

  // Custom per-course layout (CYBR 4310, ITSY 1371…) when the imported template declares tabs.
  // Templates without tabs (ITSY 2301) keep the original fixed layout below, unchanged.
  const customTabs = data.tabs ?? [];
  const isCustom = customTabs.length > 0;
  const attachments = data.attachments ?? [];
  const tabs = isCustom
    ? [
        ...FIXED_TABS,
        ...customTabs.map(t => ({ id: `c:${t.key}`, label: t.label, icon: LayoutList })),
        ...(attachments.length > 0 ? [{ id: 'files', label: 'Project Files', icon: FolderOpen }] : []),
        { id: 'rubric', label: 'Rubric', icon: Shield },
        { id: 'grade',  label: 'Grade & Feedback', icon: GraduationCap },
      ]
    : [...FIXED_TABS, ...ADDITIONAL_TABS];
  const sectionsForTab = (tabKey: string) => (data.studentContent ?? []).filter(s => s.tab === tabKey);

  // Group student content sections by tab
  const contentByTab: Record<string, ContentSection[]> = {
    scenario: [],
    deliverables: [],
    topology: [],
    report: [],
    presentation: [],
    'ai-use': [],
  };
  for (const section of data.studentContent ?? []) {
    if (['company-profile','locations','business-operations','current-environment',
         'fixed-requirements','management-preferences','constraints','threat-context','unknowns'].includes(section.key)) {
      contentByTab.scenario.push(section);
    } else if (['required-deliverables','report-organization'].includes(section.key)) {
      contentByTab.deliverables.push(section);
    } else if (section.key === 'topology') {
      contentByTab.topology.push(section);
    } else if (section.key === 'research') {
      contentByTab.report.push(section);
    } else if (section.key === 'presentation') {
      contentByTab.presentation.push(section);
    } else if (section.key === 'ai-use') {
      contentByTab['ai-use'].push(section);
    }
  }

  const evaluationPublished = data.evaluation?.state === 'published';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-16">
      {/* ── Header ───────────────────────────────────────────────────────────── */}
      <div className="px-4 sm:px-6 pt-6 pb-4 border-b border-slate-800/60">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-500/20 flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5 text-indigo-400" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-100">{data.name ?? 'Final Project'}</h1>
            <p className="text-xs text-slate-400 mt-0.5">{activeSection?.courseCode ?? ''}</p>
          </div>
          <button
            onClick={load}
            className="ml-auto p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition-colors"
            aria-label="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Canvas submission reminder */}
        <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20">
          <AlertCircle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
          <p className="text-xs text-amber-300">All project files are submitted through <strong>Canvas</strong>, not through ProfSteve Hub.</p>
        </div>
      </div>

      {/* ── Tab bar ──────────────────────────────────────────────────────────── */}
      <div className="overflow-x-auto border-b border-slate-800/60 scrollbar-none">
        <div className="flex min-w-max px-4 sm:px-6">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex items-center gap-1.5 px-3 py-3 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === id
                  ? 'border-indigo-400 text-indigo-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Tab content ──────────────────────────────────────────────────────── */}
      <div className="px-4 sm:px-6 py-6 max-w-4xl mx-auto space-y-4">

        {/* Overview */}
        {activeTab === 'overview' && (
          <div className="space-y-4">
            <PresentationSlotCard courseId={courseId} />
            {data.summary && (
              <SectionCard title="Project Summary">
                <p>{data.summary}</p>
              </SectionCard>
            )}
            {(data.quickFacts ?? []).length > 0 && (
              <SectionCard title="Quick Facts">
                <dl className="divide-y divide-slate-700/40">
                  {(data.quickFacts ?? []).map((f, i) => (
                    <div key={i} className="flex gap-3 py-2 first:pt-0 last:pb-0">
                      <dt className="text-slate-400 font-medium w-40 shrink-0">{f.label}</dt>
                      <dd className="text-slate-300">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              </SectionCard>
            )}
            {isCustom && <FilesCard files={attachments} courseId={courseId} />}
            {/* Overview content section */}
            {(data.studentContent ?? []).filter(s => s.key === 'overview').map(s => (
              <SectionCard key={s.key} title={s.title}>
                <ContentBlock section={s} />
              </SectionCard>
            ))}
          </div>
        )}

        {/* My Group */}
        {activeTab === 'my-group' && (
          <div className="space-y-4">
            {data.group ? (
              <SectionCard title="Your Group">
                <p className="text-base font-semibold text-slate-100 mb-3">{data.group.name}</p>
                <ul className="space-y-2">
                  {data.group.members.map((m, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm text-slate-300">
                      <Users className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                      {m.name}
                    </li>
                  ))}
                </ul>
              </SectionCard>
            ) : (
              <div className="rounded-2xl bg-slate-800/60 border border-slate-700/40 p-6 text-center space-y-2">
                <Clock3 className="w-8 h-8 text-slate-600 mx-auto" aria-hidden="true" />
                <p className="text-sm text-slate-400">Your professor has not assigned your group yet.</p>
                <p className="text-xs text-slate-500">All project content is available below while you wait.</p>
              </div>
            )}
          </div>
        )}

        {/* Custom tabs (per-course layout) */}
        {isCustom && activeTab.startsWith('c:') && (
          <div className="space-y-4">
            {sectionsForTab(activeTab.slice(2)).length === 0
              ? <p className="text-sm text-slate-400">No content in this section yet.</p>
              : sectionsForTab(activeTab.slice(2)).map(s => (
                <SectionCard key={s.key} title={s.title}>
                  <ContentBlock section={s} />
                </SectionCard>
              ))}
          </div>
        )}

        {isCustom && activeTab === 'files' && (
          <div className="space-y-4">
            <FilesCard files={attachments} courseId={courseId} />
          </div>
        )}

        {/* Business Requirements / Scenario */}
        {activeTab === 'scenario' && (
          <div className="space-y-4">
            {contentByTab.scenario.length === 0
              ? <p className="text-sm text-slate-400">No scenario content available yet.</p>
              : contentByTab.scenario.map(s => (
                <Accordion key={s.key} title={s.title}>
                  <ContentBlock section={s} />
                </Accordion>
              ))
            }
          </div>
        )}

        {/* Required Deliverables */}
        {activeTab === 'deliverables' && (
          <div className="space-y-4">
            {contentByTab.deliverables.length === 0
              ? <p className="text-sm text-slate-400">No deliverable information available yet.</p>
              : contentByTab.deliverables.map(s => (
                <SectionCard key={s.key} title={s.title}>
                  <ContentBlock section={s} />
                </SectionCard>
              ))
            }
          </div>
        )}

        {/* Logical Topology */}
        {activeTab === 'topology' && (
          <div className="space-y-4">
            {contentByTab.topology.length === 0
              ? <p className="text-sm text-slate-400">No topology requirements available yet.</p>
              : contentByTab.topology.map(s => (
                <SectionCard key={s.key} title={s.title}>
                  <ContentBlock section={s} />
                </SectionCard>
              ))
            }
          </div>
        )}

        {/* Report Guidance */}
        {activeTab === 'report' && (
          <div className="space-y-4">
            {contentByTab.report.length === 0
              ? <p className="text-sm text-slate-400">No report guidance available yet.</p>
              : contentByTab.report.map(s => (
                <SectionCard key={s.key} title={s.title}>
                  <ContentBlock section={s} />
                </SectionCard>
              ))
            }
          </div>
        )}

        {/* Presentation */}
        {activeTab === 'presentation' && (
          <div className="space-y-4">
            {contentByTab.presentation.length === 0
              ? <p className="text-sm text-slate-400">No presentation information available yet.</p>
              : contentByTab.presentation.map(s => (
                <SectionCard key={s.key} title={s.title}>
                  <ContentBlock section={s} />
                </SectionCard>
              ))
            }
          </div>
        )}

        {/* Rubric */}
        {activeTab === 'rubric' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-200">Grading Rubric</h2>
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                {data.rubric?.totalPoints ?? 100} points total
              </span>
            </div>
            {(data.rubric?.criteria ?? []).map((c, idx, all) => (
              <div key={c.key} className="space-y-2">
              {c.group && c.group !== all[idx - 1]?.group && (
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 pt-2">
                  {c.group} · {all.filter(x => x.group === c.group).reduce((s, x) => s + x.points, 0)} pts
                </h3>
              )}
              <div className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-200 flex items-center gap-2 flex-wrap">
                    {c.name}
                    {c.scope === 'individual' && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">Individual score</span>}
                    {c.scope === 'shared' && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">Team score</span>}
                  </span>
                  <span className="text-xs font-bold text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20 shrink-0">
                    {c.points} pts
                  </span>
                </div>
                {c.description && <p className="text-xs text-slate-400">{c.description}</p>}
                {c.fullCredit && (
                  <div className="flex items-start gap-1.5 text-xs text-emerald-400 bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-2">
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                    <span><strong>Full credit:</strong> {c.fullCredit}</span>
                  </div>
                )}
                {(c.performanceBands ?? []).length > 0 && (
                  <div className="space-y-1 pt-1">
                    {(c.performanceBands ?? []).map((b, i) => (
                      <div key={i} className="text-xs text-slate-400 flex gap-2">
                        {b.points != null && (
                          <span className="font-mono text-slate-300 w-8 shrink-0">{b.points}p</span>
                        )}
                        <span className="font-medium text-slate-300">{b.label}:</span>
                        <span>{b.description}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              </div>
            ))}
            {isCustom && sectionsForTab('rubric').map(s => (
              <SectionCard key={s.key} title={s.title}>
                <ContentBlock section={s} />
              </SectionCard>
            ))}
          </div>
        )}

        {/* AI Use */}
        {activeTab === 'ai-use' && (
          <div className="space-y-4">
            {contentByTab['ai-use'].length === 0
              ? <p className="text-sm text-slate-400">No AI use policy available yet.</p>
              : contentByTab['ai-use'].map(s => (
                <SectionCard key={s.key} title={s.title}>
                  <ContentBlock section={s} />
                </SectionCard>
              ))
            }
          </div>
        )}

        {/* Grade & Feedback */}
        {activeTab === 'grade' && (
          <div className="space-y-4">
            {!evaluationPublished ? (
              <div className="rounded-2xl bg-slate-800/60 border border-slate-700/40 p-6 text-center space-y-2">
                <Clock3 className="w-8 h-8 text-slate-600 mx-auto" aria-hidden="true" />
                <p className="text-sm text-slate-400">
                  {data.group
                    ? 'Your grade has not been published yet. Check back after your presentation.'
                    : 'Grades are available after your group is assigned and your presentation is graded.'}
                </p>
              </div>
            ) : (
              <>
                {/* Score summary */}
                <div className="rounded-2xl bg-slate-800/60 border border-slate-700/40 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-200">Total Score</span>
                    <span className="text-2xl font-bold text-indigo-300">{data.evaluation!.totalScore} / 100</span>
                  </div>
                  <ScoreBar score={data.evaluation!.totalScore} max={100} />
                  {data.evaluation!.publishedAt && (
                    <p className="text-xs text-slate-500">
                      Published {new Date(data.evaluation!.publishedAt).toLocaleDateString()}
                    </p>
                  )}
                </div>

                {/* Criterion breakdown */}
                {(data.rubric?.criteria ?? []).length > 0 && (
                  <SectionCard title="Criterion Scores">
                    <div className="space-y-3">
                      {(data.rubric?.criteria ?? []).map(c => {
                        const entry = data.evaluation!.criterionScores[c.key];
                        const score = entry?.score ?? 0;
                        const fb = entry?.feedback ?? '';
                        return (
                          <div key={c.key} className="space-y-1 pb-3 border-b border-slate-700/40 last:border-0 last:pb-0">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium text-slate-300">{c.name}</span>
                              <span className="text-xs font-mono text-slate-300">{score} / {c.points}</span>
                            </div>
                            <ScoreBar score={score} max={c.points} />
                            {fb && <p className="text-xs text-slate-400 italic pt-1">{fb}</p>}
                          </div>
                        );
                      })}
                    </div>
                  </SectionCard>
                )}

                {/* Overall feedback */}
                {data.evaluation!.overallFeedback && (
                  <SectionCard title="Overall Feedback">
                    <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {data.evaluation!.overallFeedback}
                    </p>
                  </SectionCard>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
