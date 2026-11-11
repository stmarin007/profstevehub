import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, ChevronRight, CheckCircle2 } from 'lucide-react';
import { ARCHIVED_COURSE_IDS } from './InstructorCourseTabs';

/** Lab Guides are available in every course (current and future) except archived ones. */
export const labGuidesEnabled = (courseId: string) => !!courseId && !ARCHIVED_COURSE_IDS.includes(courseId);

interface GuideCard { guideId: string; title: string; subtitle: string; moduleCount: number; completedCount: number; }

/** Lab Guides cards shown at the top of the Labs page. Renders nothing if the course has none. */
export default function LabGuidesList({ courseId }: { courseId: string }) {
  const navigate = useNavigate();
  const [guides, setGuides] = useState<GuideCard[]>([]);

  useEffect(() => {
    let alive = true;
    fetch(`/api/student/lab-guides?courseId=${encodeURIComponent(courseId)}`, { credentials: 'include' })
      .then(r => (r.ok ? r.json() : { guides: [] }))
      .then(d => { if (alive) setGuides(d.guides ?? []); })
      .catch(() => {});
    return () => { alive = false; };
  }, [courseId]);

  if (guides.length === 0) return null;
  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold text-slate-300 flex items-center gap-2"><BookOpen className="w-4 h-4 text-sky-400" />Lab Guides</h2>
      {guides.map(g => {
        const pct = g.moduleCount ? Math.round((g.completedCount / g.moduleCount) * 100) : 0;
        return (
          <button key={g.guideId} onClick={() => navigate(`/labs/guide/${g.guideId}`)}
            className="w-full text-left rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-900/30 via-slate-800 to-slate-800 hover:border-sky-400/60 transition-colors p-5 flex items-center gap-4">
            <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0"><BookOpen className="w-5 h-5 text-sky-300" /></div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-slate-100">{g.title}</p>
              {g.subtitle && <p className="text-xs text-slate-400 truncate">{g.subtitle}</p>}
              <div className="flex items-center gap-2 mt-2">
                <div className="flex-1 h-1.5 bg-slate-700 rounded-full overflow-hidden max-w-[220px]"><div className="h-full bg-gradient-to-r from-sky-500 to-emerald-400" style={{ width: `${pct}%` }} /></div>
                <span className="text-[11px] text-slate-400 flex items-center gap-1">{pct === 100 && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}{g.completedCount}/{g.moduleCount} modules</span>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-500 shrink-0" />
          </button>
        );
      })}
    </div>
  );
}
