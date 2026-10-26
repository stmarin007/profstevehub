/**
 * AdminFinalProject.tsx
 * Final Project admin panel — import, groups, and grading.
 * Follows the same visual and interaction conventions as the Lab Pods admin panel.
 */
import { useState, useEffect, useCallback } from 'react';
import {
  Upload, Users, GraduationCap,
  Plus, Pencil, Trash2, Save, CheckCircle2, AlertCircle,
  RefreshCw, EyeOff, CalendarClock, FolderOpen, Download,
} from 'lucide-react';
import { cn } from '../lib';
import { ALL_SECTIONS } from '../mock-data';

const COURSE_OPTIONS = ALL_SECTIONS.map(s => ({ id: s.sectionId, label: `${s.courseCode} — ${s.title}` }));



// ── Shared helpers ─────────────────────────────────────────────────────────────
function Badge({ children, color = 'slate' }: { children: React.ReactNode; color?: 'slate' | 'indigo' | 'emerald' | 'amber' | 'red' }) {
  const colors = {
    slate: 'bg-slate-700/60 text-slate-300 border-slate-600/40',
    indigo: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    emerald: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    amber: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    red: 'bg-red-500/20 text-red-300 border-red-500/30',
  };
  return (
    <span className={cn('inline-flex items-center text-xs font-medium px-2 py-0.5 rounded-full border', colors[color])}>
      {children}
    </span>
  );
}

function ErrorBox({ msg }: { msg: string }) {
  if (!msg) return null;
  return (
    <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{msg}</span>
    </div>
  );
}

function SuccessBox({ msg }: { msg: string }) {
  if (!msg) return null;
  return (
    <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{msg}</span>
    </div>
  );
}

// ── Types ─────────────────────────────────────────────────────────────────────
interface RubricCategory { id: string; name: string; weight: number; }
interface RubricCriterion { key: string; name: string; points: number; }
interface Group {
  groupId: string;
  name: string;
  status: string;
  members: string[];
  evalState: string;
  evalTotal: number;
}
interface EnrolledStudent { email: string; firstName: string; lastName: string; }
interface FinalProjectConfig {
  templateKey: string;
  name: string;           // template name / menu label
  importedAt: string;
  importedBy: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. Import subview
// ─────────────────────────────────────────────────────────────────────────────
function ImportSubview({ course, onRefresh }: { course: string; onRefresh: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [json, setJson] = useState<any>(null);
  const [preview, setPreview] = useState<any>(null);
  const [rubricCategories, setRubricCategories] = useState<RubricCategory[]>([]);
  const [mappedItemId, setMappedItemId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  // Load rubric categories for the grade item picker
  useEffect(() => {
    if (!course || course === 'all') { setRubricCategories([]); return; }
    fetch(`/api/instructor/rubric?courseId=${course}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : { categories: [] })
      .then(d => {
        const cats: RubricCategory[] = d.categories ?? [];
        setRubricCategories(cats);
        // Auto-select the suggested grade item if name matches
        const suggested = cats.find(c =>
          c.name.toLowerCase().includes('final') || c.name.toLowerCase().includes('project')
        );
        if (suggested) setMappedItemId(suggested.id);
      })
      .catch(() => setRubricCategories([]));
  }, [course]);

  async function handleFile(f: File) {
    setFile(f); setError(''); setPreview(null); setSuccess(''); setJson(null);
    let parsed: any;
    try {
      const text = await f.text();
      parsed = JSON.parse(text);
    } catch {
      setError('Could not parse file — make sure it is valid JSON.'); return;
    }
    setBusy(true);
    try {
      const r = await fetch('/api/instructor/final-project/import-validate', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const d = await r.json();
      if (!d.valid) { setError((d.errors ?? []).join('; ')); return; }
      setJson(parsed);
      setPreview(d.preview);
      if (d.warnings?.length > 0) setError('Warnings: ' + d.warnings.join('; '));
    } catch (e: any) {
      setError(e?.message ?? 'Validation failed');
    } finally { setBusy(false); }
  }

  async function commitImport() {
    if (!json || !course || !mappedItemId) {
      setError('Select a course and a grade item before importing.'); return;
    }
    setBusy(true); setError(''); setSuccess('');
    try {
      const selectedItem = rubricCategories.find(c => c.id === mappedItemId);
      const r = await fetch('/api/instructor/final-project/import-commit', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateJson: json,
          courseId: course,
          mappedGradeItemId: mappedItemId,
          mappedGradeItemName: selectedItem?.name ?? '',
        }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? 'Import failed'); return; }
      setSuccess(`Template ${d.action === 'created' ? 'imported' : 'updated'} successfully. Go to Groups to create student groups.`);
      setFile(null); setJson(null); setPreview(null);
      onRefresh();
    } catch (e: any) {
      setError(e?.message ?? 'Import failed');
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
        <Upload className="w-4 h-4 text-indigo-400" />
        Import Final Project Template
      </h3>

      {course === 'all' && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
          Select a specific course above before importing.
        </div>
      )}

      {/* File upload */}
      <label className="block">
        <div className={cn(
          'border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors',
          'border-slate-700 hover:border-indigo-500/50 hover:bg-indigo-500/5'
        )}>
          <Upload className="w-8 h-8 text-slate-500 mx-auto mb-2" />
          <p className="text-sm text-slate-400">
            {file ? file.name : 'Click to select itsy2301-final-project-template.json'}
          </p>
          <p className="text-xs text-slate-600 mt-1">JSON file only</p>
        </div>
        <input
          type="file" accept=".json" className="sr-only"
          onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
        />
      </label>

      {busy && <div className="flex items-center gap-2 text-sm text-slate-400"><RefreshCw className="w-4 h-4 animate-spin" /> Processing…</div>}
      <ErrorBox msg={error} />
      <SuccessBox msg={success} />

      {/* Preview */}
      {preview && (
        <div className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4 space-y-3">
          <h4 className="text-xs font-semibold text-slate-300 uppercase tracking-wide">Import Preview</h4>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
            {[
              ['Template', preview.templateName],
              ['Import key', preview.importKey],
              ['Schema version', preview.schemaVersion],
              ['Menu label', preview.menuLabel],
              ['Rubric total', `${preview.rubricTotal} points`],
              ['Criteria', `${preview.criteriaCount} items`],
              ['Content sections', `${(preview.contentSections ?? []).length}`],
              ['Submission location', preview.submissionLocation],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-2 text-xs">
                <dt className="text-slate-500 w-36 shrink-0">{k}</dt>
                <dd className="text-slate-300 font-medium">{v}</dd>
              </div>
            ))}
          </dl>

          {/* Criteria list */}
          <details className="text-xs text-slate-400">
            <summary className="cursor-pointer hover:text-slate-200 select-none">Rubric criteria</summary>
            <ul className="mt-2 space-y-0.5 pl-3">
              {(preview.criteria ?? []).map((c: any, i: number) => (
                <li key={i}>{c.name} — {c.points} pts</li>
              ))}
            </ul>
          </details>

          {/* Grade item picker */}
          <div className="space-y-1 pt-2 border-t border-slate-700/40">
            <label className="text-xs font-medium text-slate-300">
              Map to existing gradebook item
              {preview.suggestedGradeItemName && (
                <span className="ml-2 text-slate-500">(suggested: {preview.suggestedGradeItemName})</span>
              )}
            </label>
            {rubricCategories.length === 0 ? (
              <p className="text-xs text-amber-300">No grade categories found for this course — select the correct course above first.</p>
            ) : (
              <select
                value={mappedItemId}
                onChange={e => setMappedItemId(e.target.value)}
                className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="">— choose a grade item —</option>
                {rubricCategories.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({c.weight}%)</option>
                ))}
              </select>
            )}
          </div>

          {/* Commit */}
          <button
            onClick={commitImport}
            disabled={busy || !mappedItemId || course === 'all'}
            className="w-full py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
          >
            {busy ? 'Importing…' : 'Commit Import'}
          </button>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Groups subview
// ─────────────────────────────────────────────────────────────────────────────
function GroupsSubview({ course }: { course: string }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [students, setStudents] = useState<EnrolledStudent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Create group form
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newMembers, setNewMembers] = useState<string[]>([]);
  const [createBusy, setCreateBusy] = useState(false);

  // Edit group
  const [editGroup, setEditGroup] = useState<Group | null>(null);
  const [editName, setEditName] = useState('');
  const [editMembers, setEditMembers] = useState<string[]>([]);
  const [editBusy, setEditBusy] = useState(false);

  const load = useCallback(async () => {
    if (!course || course === 'all') return;
    setLoading(true); setError('');
    try {
      const [gRes, sRes] = await Promise.all([
        fetch(`/api/instructor/final-project/groups?courseId=${course}`, { credentials: 'include' }),
        fetch(`/api/instructor/enrolled-students?courseId=${course}`, { credentials: 'include' }),
      ]);
      if (gRes.ok) {
        const d = await gRes.json();
        const loaded: Group[] = d.groups ?? [];
        setGroups(loaded);
        // Auto-open form when no groups exist so the UI is immediately usable
        if (loaded.filter((g: Group) => g.status === 'active').length === 0) setShowCreate(true);
      }
      if (sRes.ok) { const d = await sRes.json(); setStudents(d.students ?? []); }
      else { setError('Could not load enrolled students. Make sure students are enrolled in this course.'); }
    } catch { setError('Failed to load groups'); }
    finally { setLoading(false); }
  }, [course]);

  useEffect(() => { load(); }, [load]);

  async function createGroup() {
    if (!newName.trim()) { setError('Group name required'); return; }
    if (newMembers.length === 0) { setError('Select at least 1 member'); return; }
    setCreateBusy(true); setError(''); setSuccess('');
    try {
      const r = await fetch('/api/instructor/final-project/groups', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, name: newName.trim(), members: newMembers }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? 'Failed to create group'); return; }
      setSuccess(`Group "${newName}" created.`);
      setNewName(''); setNewMembers([]); setShowCreate(false);
      await load();
    } catch (e: any) { setError(e?.message ?? 'Failed'); }
    finally { setCreateBusy(false); }
  }

  async function saveEdit() {
    if (!editGroup) return;
    setEditBusy(true); setError(''); setSuccess('');
    try {
      const r = await fetch('/api/instructor/final-project/groups', {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, groupId: editGroup.groupId, name: editName, members: editMembers }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? 'Failed to update'); return; }
      setSuccess(`Group "${editName}" updated.`);
      setEditGroup(null);
      await load();
    } catch (e: any) { setError(e?.message ?? 'Failed'); }
    finally { setEditBusy(false); }
  }

  async function archiveGroup(g: Group) {
    if (!confirm(`Archive group "${g.name}"? This can be undone by re-creating the group.`)) return;
    setError(''); setSuccess('');
    try {
      const r = await fetch('/api/instructor/final-project/groups', {
        method: 'DELETE', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, groupId: g.groupId }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? 'Failed'); return; }
      setSuccess(`Group "${g.name}" archived.`);
      await load();
    } catch (e: any) { setError(e?.message ?? 'Failed'); }
  }

  function startEdit(g: Group) {
    setEditGroup(g); setEditName(g.name); setEditMembers([...g.members]);
  }

  const toggleMember = (email: string, selected: string[], setSelected: (v: string[]) => void) => {
    setSelected(selected.includes(email) ? selected.filter(e => e !== email) : [...selected, email]);
  };

  if (course === 'all') return (
    <p className="text-sm text-slate-400">Select a specific course above to manage groups.</p>
  );

  const activeGroups = groups.filter(g => g.status === 'active');
  const archivedGroups = groups.filter(g => g.status !== 'active');

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-400" />
          Student Groups ({activeGroups.length} active)
        </h3>
        <div className="flex gap-2">
          <button onClick={load} className="p-1.5 text-slate-400 hover:text-slate-200 transition-colors" aria-label="Refresh">
            <RefreshCw className="w-4 h-4" />
          </button>
          {!showCreate && (
            <button
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New Group
            </button>
          )}
        </div>
      </div>

      <ErrorBox msg={error} />
      <SuccessBox msg={success} />

      {loading && <div className="flex items-center gap-2 text-sm text-slate-400"><RefreshCw className="w-4 h-4 animate-spin" /> Loading students and groups…</div>}

      {/* ── Create group form — shown by default when 0 groups exist ── */}
      {showCreate && (
        <div className="rounded-xl bg-indigo-950/40 border border-indigo-500/30 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-indigo-200 flex items-center gap-2">
              <Plus className="w-4 h-4" />
              Create New Group
            </h4>
            {activeGroups.length > 0 && (
              <button onClick={() => { setShowCreate(false); setNewName(''); setNewMembers([]); }}
                className="text-xs text-slate-400 hover:text-slate-200 transition-colors px-2 py-1 rounded hover:bg-slate-700">
                Cancel
              </button>
            )}
          </div>

          {/* Group name */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wide">Group Name</label>
            <input
              type="text"
              placeholder="e.g. Ninja Corp Team 1"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              autoFocus
            />
          </div>

          {/* Member selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wide">Assign Members</label>
              <span className="text-xs text-indigo-300 font-medium">{newMembers.length} selected</span>
            </div>

            {!loading && students.length === 0 ? (
              <div className="p-4 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs text-amber-300 space-y-1">
                <p className="font-semibold">No enrolled students found for this course.</p>
                <p>Students must be enrolled in this course before you can assign them to groups. Check the Students tab.</p>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-600 bg-slate-700/40 divide-y divide-slate-700/60 max-h-56 overflow-y-auto">
                {students.map(s => (
                  <label key={s.email} className={cn(
                    'flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors',
                    newMembers.includes(s.email) ? 'bg-indigo-500/15' : 'hover:bg-slate-700/50'
                  )}>
                    <input
                      type="checkbox"
                      checked={newMembers.includes(s.email)}
                      onChange={() => toggleMember(s.email, newMembers, setNewMembers)}
                      className="w-4 h-4 rounded accent-indigo-500"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-100">{s.firstName} {s.lastName}</p>
                      <p className="text-xs text-slate-400 truncate">{s.email}</p>
                    </div>
                    {newMembers.includes(s.email) && (
                      <CheckCircle2 className="w-4 h-4 text-indigo-400 ml-auto shrink-0" />
                    )}
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-2 pt-1">
            <button
              onClick={createGroup}
              disabled={createBusy || !newName.trim() || newMembers.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
            >
              <Save className="w-4 h-4" />
              {createBusy ? 'Creating…' : 'Create Group'}
            </button>
            {newMembers.length === 0 && newName.trim() && (
              <p className="text-xs text-amber-300 self-center">Select at least 1 member to continue.</p>
            )}
            {!newName.trim() && (
              <p className="text-xs text-amber-300 self-center">Enter a group name to continue.</p>
            )}
          </div>
        </div>
      )}

      {/* Active groups */}
      {activeGroups.length === 0 && !loading && !showCreate && (
        <p className="text-sm text-slate-400">No groups yet. Click + New Group to get started.</p>
      )}
      {activeGroups.map(g => (
        <div key={g.groupId} className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4 space-y-2">
          {editGroup?.groupId === g.groupId ? (
            // Edit mode
            <div className="space-y-3">
              <input type="text" value={editName} onChange={e => setEditName(e.target.value)}
                className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500" />
              <div className="max-h-48 overflow-y-auto space-y-0.5 border border-slate-700 rounded-lg p-2">
                {students.map(s => (
                  <label key={s.email} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-700/40 cursor-pointer">
                    <input type="checkbox" checked={editMembers.includes(s.email)}
                      onChange={() => toggleMember(s.email, editMembers, setEditMembers)}
                      className="w-3.5 h-3.5 rounded" />
                    <span className="text-xs text-slate-300">{s.firstName} {s.lastName}</span>
                  </label>
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={saveEdit} disabled={editBusy}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold transition-colors">
                  <Save className="w-3.5 h-3.5" /> {editBusy ? 'Saving…' : 'Save'}
                </button>
                <button onClick={() => setEditGroup(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs text-slate-300 transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            // View mode
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold text-slate-200">{g.name}</span>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge color={g.evalState === 'published' ? 'emerald' : g.evalState === 'draft' ? 'amber' : 'slate'}>
                      {g.evalState === 'published' ? `✓ Published (${g.evalTotal}/100)` : g.evalState === 'draft' ? 'Draft saved' : 'Not graded'}
                    </Badge>
                  </div>
                </div>
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => startEdit(g)} className="p-1.5 text-slate-400 hover:text-slate-200 transition-colors" aria-label="Edit">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => archiveGroup(g)} className="p-1.5 text-slate-400 hover:text-red-400 transition-colors" aria-label="Archive">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <ul className="text-xs text-slate-400 space-y-0.5 pl-1">
                {g.members.map((email, i) => {
                  const s = students.find(st => st.email === email);
                  return (
                    <li key={i}>{s ? `${s.firstName} ${s.lastName}` : email}</li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      ))}

      {/* Archived groups (collapsed) */}
      {archivedGroups.length > 0 && (
        <details className="text-xs text-slate-500">
          <summary className="cursor-pointer hover:text-slate-300 select-none">
            {archivedGroups.length} archived group{archivedGroups.length > 1 ? 's' : ''}
          </summary>
          <ul className="mt-2 space-y-0.5 pl-3">
            {archivedGroups.map(g => <li key={g.groupId} className="text-slate-600">{g.name}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Grading subview
// ─────────────────────────────────────────────────────────────────────────────
function GradingSubview({ course }: { course: string }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [students, setStudents] = useState<EnrolledStudent[]>([]);
  const [rubricCriteria, setRubricCriteria] = useState<RubricCriterion[]>([]);
  const [selectedGroup, setSelectedGroup] = useState('');
  const [scores, setScores] = useState<Record<string, { score: string; feedback: string }>>({});
  const [overallFeedback, setOverallFeedback] = useState('');
  const [evalState, setEvalState] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    if (!course || course === 'all') return;
    setLoading(true); setError('');
    try {
      const [gRes, sRes] = await Promise.all([
        fetch(`/api/instructor/final-project/groups?courseId=${course}`, { credentials: 'include' }),
        fetch(`/api/instructor/enrolled-students?courseId=${course}`, { credentials: 'include' }),
      ]);
      if (gRes.ok) { const d = await gRes.json(); setGroups((d.groups ?? []).filter((g: Group) => g.status === 'active')); }
      if (sRes.ok) { const d = await sRes.json(); setStudents(d.students ?? []); }
    } catch { setError('Failed to load'); }
    finally { setLoading(false); }
  }, [course]);

  useEffect(() => { load(); }, [load]);

  // Load rubric + instructor-only content from the template (via student endpoint — it strips instructorOnly)
  // We fetch from a separate instructor endpoint that includes instructorOnly
  useEffect(() => {
    if (!course || course === 'all') return;
    // Fetch rubric from student endpoint (safe — no instructorOnly)
    fetch(`/api/student/final-project?courseId=${course}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : ({} as any))
      .then((d: any) => {
        if (d.active && d.rubric?.criteria) {
          setRubricCriteria(d.rubric.criteria);
          // Initialize scores to empty
          const init: Record<string, { score: string; feedback: string }> = {};
          for (const c of d.rubric.criteria) init[c.key] = { score: '', feedback: '' };
          setScores(init);
        }
      })
      .catch(() => {});
  }, [course]);

  const loadEvaluation = useCallback(async (groupId: string) => {
    if (!groupId) return;
    setError(''); setSuccess('');
    try {
      const r = await fetch(`/api/instructor/final-project/evaluation?courseId=${course}&groupId=${groupId}`, { credentials: 'include' });
      if (!r.ok) return;
      const d = await r.json();
      setEvalState(d.state ?? 'draft');
      setOverallFeedback(d.overallFeedback ?? '');
      // Populate scores from saved evaluation
      const cs = d.criterionScores ?? {};
      const newScores: Record<string, { score: string; feedback: string }> = {};
      for (const c of rubricCriteria) {
        newScores[c.key] = {
          score: cs[c.key]?.score !== undefined ? String(cs[c.key].score) : '',
          feedback: cs[c.key]?.feedback ?? '',
        };
      }
      setScores(newScores);
    } catch {}
  }, [course, rubricCriteria]);

  useEffect(() => {
    if (selectedGroup) loadEvaluation(selectedGroup);
  }, [selectedGroup, loadEvaluation]);

  function getTotal(): number {
    return rubricCriteria.reduce((s, c) => {
      const v = parseFloat(scores[c.key]?.score ?? '0');
      return s + (isNaN(v) ? 0 : v);
    }, 0);
  }

  function buildCriterionScores() {
    const out: Record<string, { score: number; feedback: string }> = {};
    for (const c of rubricCriteria) {
      const v = parseFloat(scores[c.key]?.score ?? '0');
      out[c.key] = { score: isNaN(v) ? 0 : v, feedback: scores[c.key]?.feedback ?? '' };
    }
    return out;
  }

  async function saveDraft() {
    if (!selectedGroup) { setError('Select a group first'); return; }
    setBusy(true); setError(''); setSuccess('');
    try {
      const r = await fetch('/api/instructor/final-project/evaluation/save-draft', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, groupId: selectedGroup, criterionScores: buildCriterionScores(), overallFeedback }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? 'Failed to save draft'); return; }
      setSuccess(`Draft saved. Total: ${d.totalScore}/100`);
      setEvalState('draft');
    } catch (e: any) { setError(e?.message ?? 'Failed'); }
    finally { setBusy(false); }
  }

  async function publish() {
    if (!selectedGroup) { setError('Select a group first'); return; }
    if (!confirm('Publish this grade? This writes the score to the Grades section for all group members.')) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      // Save draft first to ensure latest scores are persisted
      await fetch('/api/instructor/final-project/evaluation/save-draft', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, groupId: selectedGroup, criterionScores: buildCriterionScores(), overallFeedback }),
      });
      const r = await fetch('/api/instructor/final-project/evaluation/publish', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, groupId: selectedGroup }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? 'Publish failed'); return; }
      setSuccess(`Published! Grade written to ${d.membersUpdated} student(s) in the Grades section.`);
      setEvalState('published');
    } catch (e: any) { setError(e?.message ?? 'Failed'); }
    finally { setBusy(false); }
  }

  async function unpublish() {
    if (!selectedGroup) return;
    if (!confirm('Unpublish? The evaluation returns to draft. Existing grades are not reverted — you must republish to update them.')) return;
    setBusy(true); setError(''); setSuccess('');
    try {
      const r = await fetch('/api/instructor/final-project/evaluation/unpublish', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, groupId: selectedGroup }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? 'Failed'); return; }
      setSuccess('Evaluation set to draft. Republish to update student grades.');
      setEvalState('draft');
    } catch (e: any) { setError(e?.message ?? 'Failed'); }
    finally { setBusy(false); }
  }

  if (course === 'all') return (
    <p className="text-sm text-slate-400">Select a specific course above to grade groups.</p>
  );

  const selectedGroupData = groups.find(g => g.groupId === selectedGroup);

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
        <GraduationCap className="w-4 h-4 text-indigo-400" />
        Grade Group Presentations
      </h3>

      {/* Group selector */}
      <div className="space-y-1">
        <label className="text-xs font-medium text-slate-300">Select group</label>
        <select
          value={selectedGroup}
          onChange={e => { setSelectedGroup(e.target.value); setEvalState(''); setScores({}); setOverallFeedback(''); }}
          className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        >
          <option value="">— choose a group —</option>
          {groups.map(g => (
            <option key={g.groupId} value={g.groupId}>
              {g.name} ({g.members.length} member{g.members.length !== 1 ? 's' : ''})
              {g.evalState === 'published' ? ' ✓' : g.evalState === 'draft' ? ' …' : ''}
            </option>
          ))}
        </select>
      </div>

      {loading && <div className="flex items-center gap-2 text-sm text-slate-400"><RefreshCw className="w-4 h-4 animate-spin" /> Loading…</div>}
      <ErrorBox msg={error} />
      <SuccessBox msg={success} />

      {selectedGroup && (
        <>
          {/* Status + group members */}
          <div className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">{selectedGroupData?.name}</span>
              <Badge color={evalState === 'published' ? 'emerald' : evalState === 'draft' ? 'amber' : 'slate'}>
                {evalState === 'published' ? `Published (${getTotal()}/100)` : evalState === 'draft' ? 'Draft' : 'Not yet graded'}
              </Badge>
            </div>
            <ul className="text-xs text-slate-400 space-y-0.5">
              {(selectedGroupData?.members ?? []).map((email, i) => {
                const s = students.find(st => st.email === email);
                return <li key={i}>{s ? `${s.firstName} ${s.lastName}` : email}</li>;
              })}
            </ul>
          </div>

          {/* Rubric criteria */}
          {rubricCriteria.length === 0 && (
            <p className="text-xs text-amber-300">No rubric found. Import the Final Project template first.</p>
          )}
          <div className="space-y-3">
            {rubricCriteria.map(c => (
              <div key={c.key} className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">{c.name}</span>
                  <span className="text-xs text-slate-400">/ {c.points} pts</span>
                </div>
                <div className="flex gap-2 items-center">
                  <label className="text-xs text-slate-400 w-12 shrink-0">Score</label>
                  <input
                    type="number" min={0} max={c.points} step={0.5}
                    value={scores[c.key]?.score ?? ''}
                    onChange={e => setScores(prev => ({
                      ...prev,
                      [c.key]: { ...prev[c.key], score: e.target.value },
                    }))}
                    className="w-20 bg-slate-700 border border-slate-600 rounded-lg px-2 py-1.5 text-sm text-slate-200 text-center focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    aria-label={`Score for ${c.name}`}
                  />
                  <span className="text-xs text-slate-500">of {c.points}</span>
                </div>
                <textarea
                  placeholder="Criterion feedback (optional)"
                  value={scores[c.key]?.feedback ?? ''}
                  onChange={e => setScores(prev => ({
                    ...prev,
                    [c.key]: { ...prev[c.key], feedback: e.target.value },
                  }))}
                  rows={2}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
                  aria-label={`Feedback for ${c.name}`}
                />
              </div>
            ))}
          </div>

          {/* Total */}
          {rubricCriteria.length > 0 && (
            <div className="flex items-center justify-between rounded-xl bg-slate-800/60 border border-slate-700/40 p-4">
              <span className="text-sm font-semibold text-slate-200">Total</span>
              <span className="text-xl font-bold text-indigo-300">{getTotal()} / 100</span>
            </div>
          )}

          {/* Overall feedback */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-300">Overall Feedback</label>
            <textarea
              placeholder="Overall comments for the group…"
              value={overallFeedback}
              onChange={e => setOverallFeedback(e.target.value)}
              rows={4}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
            />
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            <button onClick={saveDraft} disabled={busy}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-slate-200 text-sm font-semibold transition-colors">
              <Save className="w-4 h-4" />
              {busy ? 'Saving…' : 'Save Draft'}
            </button>
            {evalState !== 'published' ? (
              <button onClick={publish} disabled={busy}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-semibold transition-colors">
                <CheckCircle2 className="w-4 h-4" />
                {busy ? 'Publishing…' : 'Publish Grade & Feedback'}
              </button>
            ) : (
              <button onClick={unpublish} disabled={busy}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 disabled:opacity-40 text-white text-sm font-semibold transition-colors">
                <EyeOff className="w-4 h-4" />
                {busy ? '…' : 'Unpublish (Revise)'}
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500">
            <strong>Draft</strong> — saves progress, does not change student grades.<br />
            <strong>Publish</strong> — writes the score to the Grades section for every group member.
          </p>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Presentation Schedule subview (additive)
// ─────────────────────────────────────────────────────────────────────────────
interface AdminSlot {
  slotId: string; label: string; endLabel: string; day?: string; taken: boolean;
  groupId: string | null; groupName: string | null;
  claimedByName: string | null; claimedByEmail: string | null; claimedAt: string | null;
  assignedByInstructor: boolean;
}
interface AdminSlotGroup { groupId: string; name: string; slotId: string | null; }

function ScheduleSubview({ course }: { course: string }) {
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [dateLabel, setDateLabel] = useState('');
  const [slots, setSlots] = useState<AdminSlot[]>([]);
  const [groups, setGroups] = useState<AdminSlotGroup[]>([]);
  const [assignPick, setAssignPick] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const r = await fetch(`/api/instructor/final-project/slots?courseId=${course}`, { credentials: 'include' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? `HTTP ${r.status}`);
      setEnabled(!!d.enabled);
      setDateLabel(d.dateLabel ?? '');
      setSlots(d.slots ?? []);
      setGroups(d.groups ?? []);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load schedule');
    } finally {
      setLoading(false);
    }
  }, [course]);

  useEffect(() => { load(); }, [load]);

  async function release(slot: AdminSlot) {
    if (!window.confirm(`Release ${slot.label} from "${slot.groupName}"? The group will be able to pick a new slot.`)) return;
    setBusy(slot.slotId); setError(''); setSuccess('');
    try {
      const r = await fetch('/api/instructor/final-project/slots/release', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, slotId: slot.slotId }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? 'Release failed');
      setSuccess(`${slot.label} released.`);
      await load();
    } catch (e: any) { setError(e?.message); } finally { setBusy(null); }
  }

  async function assign(slot: AdminSlot) {
    const groupId = assignPick[slot.slotId];
    if (!groupId) return;
    const g = groups.find(x => x.groupId === groupId);
    setBusy(slot.slotId); setError(''); setSuccess('');
    try {
      const r = await fetch('/api/instructor/final-project/slots/assign', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, slotId: slot.slotId, groupId }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? 'Assign failed');
      setSuccess(`${g?.name ?? 'Group'} assigned to ${slot.label}.`);
      setAssignPick(p => ({ ...p, [slot.slotId]: '' }));
      await load();
    } catch (e: any) { setError(e?.message); } finally { setBusy(null); }
  }

  if (loading && slots.length === 0) {
    return <div className="flex items-center gap-2 text-sm text-slate-400 py-6"><RefreshCw className="w-4 h-4 animate-spin" /> Loading schedule…</div>;
  }
  if (!enabled) {
    return (
      <div className="flex items-start gap-2 p-3 rounded-lg bg-slate-800/60 border border-slate-700/40 text-xs text-slate-400">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        Presentation slot booking is not enabled for this course.
      </div>
    );
  }

  const booked = slots.filter(s => s.taken).length;
  const unscheduled = groups.filter(g => !g.slotId);
  const slotLabel = (id: string | null) => slots.find(s => s.slotId === id)?.label ?? '';

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-indigo-400" /> Presentation Schedule
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{dateLabel}</p>
          </div>
          <button onClick={load} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700/40" aria-label="Refresh schedule">
            <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge color="indigo">{booked} / {slots.length} slots booked</Badge>
          <Badge color={unscheduled.length ? 'amber' : 'emerald'}>
            {unscheduled.length ? `${unscheduled.length} group(s) without a slot` : 'All groups scheduled'}
          </Badge>
        </div>
        {unscheduled.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {unscheduled.map(g => <Badge key={g.groupId} color="amber">{g.name}</Badge>)}
          </div>
        )}
      </div>

      <ErrorBox msg={error} />
      <SuccessBox msg={success} />

      {/* Slot list */}
      <div className="space-y-2">
        {slots.map(s => (
          <div
            key={s.slotId}
            className={cn(
              'rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center gap-3',
              s.taken ? 'bg-slate-800/60 border-slate-700/40' : 'bg-slate-900/40 border-dashed border-slate-700/60',
            )}
          >
            <div className="sm:w-36 shrink-0">
              {s.day && <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-300">{s.day}</p>}
              <p className="text-sm font-bold font-mono text-slate-100">{s.label}</p>
              <p className="text-[11px] text-slate-500">until {s.endLabel}</p>
            </div>

            {s.taken ? (
              <>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-200 truncate">{s.groupName}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {s.assignedByInstructor ? 'Assigned by instructor' : `Reserved by ${s.claimedByName}`}
                    {s.claimedAt ? ` · ${new Date(s.claimedAt).toLocaleString()}` : ''}
                  </p>
                </div>
                <button
                  onClick={() => release(s)}
                  disabled={busy === s.slotId}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 hover:bg-red-500/25 text-xs font-medium min-h-[36px] disabled:opacity-50"
                >
                  {busy === s.slotId ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  Release
                </button>
              </>
            ) : (
              <>
                <div className="flex-1 min-w-0"><Badge color="emerald">Available</Badge></div>
                <div className="flex gap-2 w-full sm:w-auto">
                  <select
                    value={assignPick[s.slotId] ?? ''}
                    onChange={e => setAssignPick(p => ({ ...p, [s.slotId]: e.target.value }))}
                    className="flex-1 sm:w-56 bg-slate-700 border border-slate-600 rounded-lg px-2 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    aria-label={`Assign a group to ${s.label}`}
                  >
                    <option value="">Assign group…</option>
                    {groups.map(g => (
                      <option key={g.groupId} value={g.groupId}>
                        {g.name}{g.slotId ? ` (move from ${slotLabel(g.slotId)})` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => assign(s)}
                    disabled={!assignPick[s.slotId] || busy === s.slotId}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold min-h-[36px] disabled:opacity-40"
                  >
                    {busy === s.slotId ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Assign
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main exported panel — owns course + project selectors
// ─────────────────────────────────────────────────────────────────────────────
// ── Project Files (e.g. evidence ZIP) ──────────────────────────────────────────
interface ProjectFile { fileId: string; label: string; fileName: string; size: number; description: string; uploadedAt: string; }
const CHUNK = 3 * 1024 * 1024; // 3 MB raw per request
const fmtBytes = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function FilesSubview({ course }: { course: string }) {
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/instructor/final-project/files?courseId=${course}`, { credentials: 'include' });
      if (r.ok) setFiles((await r.json()).files ?? []);
    } finally { setLoading(false); }
  }, [course]);
  useEffect(() => { load(); }, [load]);

  async function upload() {
    if (!file) return;
    setError(''); setSuccess(''); setProgress(0);
    const uploadId = crypto.randomUUID();
    const total = Math.max(1, Math.ceil(file.size / CHUNK));
    try {
      for (let i = 0; i < total; i++) {
        const blob = file.slice(i * CHUNK, Math.min(file.size, (i + 1) * CHUNK));
        const data = await new Promise<string>((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve((fr.result as string).split(',')[1] ?? '');
          fr.onerror = () => reject(new Error('Could not read file'));
          fr.readAsDataURL(blob);
        });
        const r = await fetch('/api/instructor/final-project/files/chunk', {
          method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ courseId: course, uploadId, index: i, data }),
        });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `Chunk ${i + 1} failed`);
        setProgress(Math.round(((i + 1) / total) * 100));
      }
      const r = await fetch('/api/instructor/final-project/files/commit', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: course, uploadId, totalChunks: total, fileName: file.name, contentType: file.type || 'application/octet-stream', size: file.size, label: label || file.name, description }),
      });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Upload failed');
      setSuccess(`${file.name} uploaded — students can download it from the Final Project page.`);
      setFile(null); setLabel(''); setDescription('');
      await load();
    } catch (e: any) { setError(e?.message ?? 'Upload failed'); }
    finally { setProgress(null); }
  }

  async function remove(f: ProjectFile) {
    if (!confirm(`Remove "${f.label}"? Students will no longer be able to download it.`)) return;
    const r = await fetch('/api/instructor/final-project/files/delete', {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId: course, fileId: f.fileId }),
    });
    if (!r.ok) setError((await r.json().catch(() => ({}))).error ?? 'Delete failed');
    await load();
  }

  return (
    <div className="space-y-4">
      {error && <ErrorBox msg={error} />}
      {success && <SuccessBox msg={success} />}

      <div className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4 space-y-3">
        <p className="text-sm font-semibold text-slate-200">Upload a file for students</p>
        <p className="text-xs text-slate-400">Files are private: only students enrolled in this course (and you) can download them. Large files (ZIPs) are fine.</p>
        <input type="file" onChange={e => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !label) setLabel(f.name.replace(/\.[^.]+$/, '')); }}
          className="block w-full text-xs text-slate-300 file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-indigo-600 file:text-white file:font-semibold hover:file:bg-indigo-500" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input value={label} onChange={e => setLabel(e.target.value)} placeholder="Display name (e.g. Evidence Handover Package)"
            className="bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Short description (optional)"
            className="bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        </div>
        {progress !== null && (
          <div className="space-y-1">
            <div className="h-2 bg-slate-700 rounded-full overflow-hidden"><div className="h-full bg-indigo-500 transition-all" style={{ width: `${progress}%` }} /></div>
            <p className="text-xs text-slate-400">Uploading… {progress}%</p>
          </div>
        )}
        <button onClick={upload} disabled={!file || progress !== null}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-sm font-semibold">
          <Upload className="w-4 h-4" /> {file ? `Upload ${file.name} (${fmtBytes(file.size)})` : 'Choose a file first'}
        </button>
      </div>

      <div className="space-y-2">
        {loading ? <p className="text-xs text-slate-500">Loading…</p>
          : files.length === 0 ? <p className="text-xs text-slate-500">No files uploaded yet.</p>
          : files.map(f => (
            <div key={f.fileId} className="flex items-center gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-700/50">
              <FolderOpen className="w-5 h-5 text-indigo-300 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-100 truncate">{f.label}</p>
                <p className="text-xs text-slate-500 truncate">{f.fileName} · {fmtBytes(f.size)} · uploaded {new Date(f.uploadedAt).toLocaleString()}</p>
              </div>
              <a href={`/api/student/final-project/file?courseId=${course}&fileId=${f.fileId}`} className="p-2 text-slate-400 hover:text-slate-100" title="Download"><Download className="w-4 h-4" /></a>
              <button onClick={() => remove(f)} className="p-2 text-slate-500 hover:text-red-400" title="Remove"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
      </div>
    </div>
  );
}

export default function AdminFinalProject({ course: initialCourse }: { course: string }) {
  type SubView = 'import' | 'groups' | 'grading' | 'schedule' | 'files';
  const [subView, setSubView] = useState<SubView>('import');
  const [refreshKey, setRefreshKey] = useState(0);

  // Step 1: Course
  const [selectedCourse, setSelectedCourse] = useState<string>(
    initialCourse && initialCourse !== 'all' ? initialCourse : ''
  );

  // Step 2: Project (loaded from API after course is picked)
  const [projects, setProjects] = useState<FinalProjectConfig[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [selectedProject, setSelectedProject] = useState<string>(''); // templateKey

  const SUB_TABS: { id: SubView; label: string; icon: React.ElementType }[] = [
    { id: 'import',  label: 'Import / Replace',  icon: Upload },
    { id: 'groups',  label: 'Groups',             icon: Users },
    { id: 'grading', label: 'Grading',            icon: GraduationCap },
    { id: 'schedule', label: 'Presentation Schedule', icon: CalendarClock },
    { id: 'files',    label: 'Project Files',         icon: FolderOpen },
  ];

  // Fetch available projects whenever course changes
  useEffect(() => {
    if (!selectedCourse) { setProjects([]); setSelectedProject(''); return; }
    setProjectsLoading(true);
    setSelectedProject('');
    setProjects([]);
    fetch(`/api/instructor/final-project/config?courseId=${selectedCourse}`, { credentials: 'include' })
      .then(r => r.ok ? r.json() : { configs: [] })
      .then((d: any) => {
        const cfgs: FinalProjectConfig[] = (d.configs ?? []).map((c: any) => ({
          templateKey: c.templateKey ?? c.rowKey,
          name: c.menuLabel ?? c.name ?? c.templateKey ?? 'Final Project',
          importedAt: c.importedAt ?? '',
          importedBy: c.importedBy ?? '',
        }));
        setProjects(cfgs);
        // Auto-select if only one project exists
        if (cfgs.length === 1) setSelectedProject(cfgs[0].templateKey);
      })
      .catch(() => setProjects([]))
      .finally(() => setProjectsLoading(false));
  }, [selectedCourse]);

  const selectedProjectData = projects.find(p => p.templateKey === selectedProject);

  return (
    <div className="space-y-5">
      {/* ── Step 1: Course selector ─────────────────────────────────────────── */}
      <div className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4 space-y-1">
        <label htmlFor="fp-course-select" className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
          Step 1 — Select Course
        </label>
        <select
          id="fp-course-select"
          value={selectedCourse}
          onChange={e => {
            setSelectedCourse(e.target.value);
            setRefreshKey(k => k + 1);
          }}
          className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">— select a course —</option>
          {COURSE_OPTIONS.map(c => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      </div>

      {!selectedCourse && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          Select a course to get started.
        </div>
      )}

      {/* ── Step 2: Project selector (shown after course is picked) ─────────── */}
      {selectedCourse && (
        <div className="rounded-xl bg-slate-800/60 border border-slate-700/40 p-4 space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor="fp-project-select" className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
              Step 2 — Select Final Project
            </label>
            {projectsLoading && <RefreshCw className="w-3.5 h-3.5 text-slate-400 animate-spin" />}
          </div>

          {!projectsLoading && projects.length === 0 ? (
            <div className="flex items-start gap-2 mt-1 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                No Final Project has been imported for this course yet.
                Click <strong>Import / Replace</strong> below to import one.
              </span>
            </div>
          ) : (
            <select
              id="fp-project-select"
              value={selectedProject}
              onChange={e => { setSelectedProject(e.target.value); setRefreshKey(k => k + 1); }}
              className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              disabled={projectsLoading}
            >
              <option value="">— select a final project —</option>
              {projects.map(p => (
                <option key={p.templateKey} value={p.templateKey}>
                  {p.name}
                  {p.importedAt ? ` (imported ${new Date(p.importedAt).toLocaleDateString()})` : ''}
                </option>
              ))}
            </select>
          )}
          {selectedProjectData && (
            <p className="text-xs text-slate-500 mt-1">
              Imported by {selectedProjectData.importedBy || 'instructor'} · Template key: <code className="text-slate-400">{selectedProjectData.templateKey}</code>
            </p>
          )}
        </div>
      )}

      {/* ── Sub-tab bar ──────────────────────────────────────────────────────── */}
      {selectedCourse && (
        <>
          <div className="flex gap-1 border-b border-slate-700/40 pb-0 overflow-x-auto scrollbar-none">
            {SUB_TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setSubView(id)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0',
                  subView === id
                    ? 'border-indigo-400 text-indigo-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                )}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {label}
              </button>
            ))}
          </div>

          {/* Groups/Grading require a project to be selected */}
          {(subView === 'groups' || subView === 'grading' || subView === 'schedule' || subView === 'files') && !selectedProject && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Select a Final Project above before managing groups or grading.
              {projects.length === 0 && ' Import a template first.'}
            </div>
          )}

          {subView === 'import' && (
            <ImportSubview
              course={selectedCourse}
              onRefresh={() => {
                setRefreshKey(k => k + 1);
                // Re-fetch projects after import
                fetch(`/api/instructor/final-project/config?courseId=${selectedCourse}`, { credentials: 'include' })
                  .then(r => r.ok ? r.json() : { configs: [] })
                  .then((d: any) => {
                    const cfgs: FinalProjectConfig[] = (d.configs ?? []).map((c: any) => ({
                      templateKey: c.templateKey ?? c.rowKey,
                      name: c.menuLabel ?? c.name ?? c.templateKey ?? 'Final Project',
                      importedAt: c.importedAt ?? '',
                      importedBy: c.importedBy ?? '',
                    }));
                    setProjects(cfgs);
                    if (cfgs.length === 1) setSelectedProject(cfgs[0].templateKey);
                  })
                  .catch(() => {});
              }}
            />
          )}
          {subView === 'groups' && selectedProject && (
            <GroupsSubview course={selectedCourse} key={`${selectedCourse}-${selectedProject}-${refreshKey}`} />
          )}
          {subView === 'grading' && selectedProject && (
            <GradingSubview course={selectedCourse} key={`${selectedCourse}-${selectedProject}-${refreshKey}`} />
          )}
          {subView === 'files' && selectedProject && (
            <FilesSubview course={selectedCourse} key={`files-${selectedCourse}-${selectedProject}-${refreshKey}`} />
          )}
          {subView === 'schedule' && selectedProject && (
            <ScheduleSubview course={selectedCourse} key={`${selectedCourse}-${selectedProject}-${refreshKey}`} />
          )}
        </>
      )}
    </div>
  );
}
