import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Eye, GraduationCap, RefreshCw } from 'lucide-react';
import { useAuthStore } from '../store';
import { ALL_SECTIONS } from '../mock-data';
import { labGuidesEnabled } from './LabGuidesList';

/**
 * INSTRUCTOR-ONLY Labs view (ADDITIVE): every lab guide for the selected course with two buttons —
 * "Student view" (exactly what students see) and "Instructor version" (instructor-only file).
 * Never rendered for students.
 */
interface Row { guideId: string; title: string; subtitle: string; published: boolean; moduleCount: number; hasInstructorVersion: boolean; instructorUpdatedAt: string; }

export default function InstructorLabGuides() {
  const navigate = useNavigate();
  const { user, instructorView } = useAuthStore();
  const courses = ALL_SECTIONS.filter(s => labGuidesEnabled(s.sectionId));
  const [course, setCourse] = useState<string>(courses.some(c => c.sectionId === instructorView) ? instructorView : (courses[0]?.sectionId ?? ''));
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  // Follow the VIEWING bar when it points at a course with guides
  useEffect(() => { if (courses.some(c => c.sectionId === instructorView)) setCourse(instructorView); }, [instructorView]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!course) return;
    let alive = true;
    setLoading(true);
    fetch(`/api/instructor/lab-guides?courseId=${encodeURIComponent(course)}`, { credentials: 'include' })
      .then(r => (r.ok ? r.json() : { guides: [] }))
      .then(d => { if (alive) setRows(d.guides ?? []); })
      .catch(() => { if (alive) setRows([]); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [course]);

  if (user?.role !== 'instructor' || courses.length === 0) return null;

  return (
    <div className="space-y-3 mb-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-sm font-semibold text-slate-300 flex items-center gap-2"><BookOpen className="w-4 h-4 text-sky-400" />Lab Guides</h2>
        <div className="flex gap-1 bg-slate-800 border border-slate-700 rounded-xl p-1">
          {courses.map(c => (
            <button key={c.sectionId} onClick={() => setCourse(c.sectionId)}
              className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition-colors ${course === c.sectionId ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-100'}`}>
              {c.courseCode}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500 flex items-center gap-2"><RefreshCw className="w-4 h-4 animate-spin" />Loading guides…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500 bg-slate-800/60 border border-slate-700 rounded-2xl p-5">No lab guides for this course yet. Upload them in Admin → Lab Guides.</p>
      ) : rows.map(g => (
        <div key={g.guideId} className="rounded-2xl border border-slate-700 bg-slate-800 p-4 flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-semibold text-slate-100">{g.title}</p>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${g.published ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10' : 'text-slate-400 border-slate-600'}`}>{g.published ? 'Visible to students' : 'Hidden from students'}</span>
            </div>
            <p className="text-xs text-slate-500">{g.moduleCount} tabs{g.hasInstructorVersion ? ` · instructor version updated ${new Date(g.instructorUpdatedAt).toLocaleDateString()}` : ' · no instructor version yet'}</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button onClick={() => navigate(`/labs/guide/${g.guideId}?course=${course}`)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium"><Eye className="w-3.5 h-3.5" />Student view</button>
            <button onClick={() => navigate(`/labs/guide/${g.guideId}?course=${course}&version=instructor`)} disabled={!g.hasInstructorVersion}
              title={g.hasInstructorVersion ? 'Open the instructor version' : 'Upload an instructor version in Admin → Lab Guides'}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-30 disabled:cursor-not-allowed text-white text-xs font-semibold"><GraduationCap className="w-3.5 h-3.5" />Instructor version</button>
          </div>
        </div>
      ))}
    </div>
  );
}
