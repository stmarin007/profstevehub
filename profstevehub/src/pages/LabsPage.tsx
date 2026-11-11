import { useEffect, useState } from 'react';
import { FlaskConical, ExternalLink, RefreshCw, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store';
import LabGuidesList, { labGuidesEnabled } from '../components/LabGuidesList';
import InstructorLabGuides from '../components/InstructorLabGuides';

interface LabAssignment {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  maxPoints: number;
  labUrl: string;
  categoryName: string;
  submission: { submitted: boolean; points: number | null; maxPoints: number; status: string } | null;
}

function formatDate(iso: string) {
  if (!iso) return 'No due date';
  try { return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
  catch { return iso; }
}

export default function LabsPage() {
  const { user, activeSection } = useAuthStore();
  const navigate = useNavigate();
  const [labs, setLabs]       = useState<LabAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  const courseId = activeSection?.sectionId ?? '';

  async function load() {
    if (!courseId) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const r = await fetch(`/api/student/assignments?courseId=${courseId}`);
      if (!r.ok) throw new Error(`${r.status}`);
      const d = await r.json();
      const allAssignments: any[] = d.assignments ?? [];
      // Filter only lab assignments (have a labUrl)
      const labItems = allAssignments.filter(a => a.labUrl);
      setLabs(labItems);
    } catch (e: any) {
      setError(`Failed to load labs: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [courseId]);

  // Instructor view — show a redirect hint
  if (user?.role === 'instructor') {
    return (
      <div className="p-6 space-y-4">
        <div className="flex items-center gap-3 mb-6">
          <FlaskConical className="w-6 h-6 text-emerald-400" />
          <h1 className="text-2xl font-bold text-slate-100">Labs</h1>
        </div>
        {/* Instructor-only: lab guides with Student view + Instructor version */}
        <InstructorLabGuides />
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-8 text-center space-y-4">
          <FlaskConical className="w-12 h-12 text-emerald-400/50 mx-auto" />
          <p className="text-slate-300 font-medium">Manage labs through the Assignments tab</p>
          <p className="text-slate-500 text-sm">Create lab assignments in Admin → Assignments by selecting a Lab category. Each lab can have an external URL that students launch directly.</p>
          <button onClick={() => navigate('/admin')} className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-medium transition-colors">
            Go to Admin → Assignments
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FlaskConical className="w-6 h-6 text-emerald-400" />
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Labs</h1>
            <p className="text-slate-400 text-sm mt-0.5">External lab exercises for this course</p>
          </div>
        </div>
        <button onClick={load} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Lab Guides — per course (additive; renders nothing when there are none) */}
      {labGuidesEnabled(courseId) && <LabGuidesList courseId={courseId} />}

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="w-6 h-6 animate-spin text-emerald-400 mr-2" />
          <span className="text-slate-400">Loading labs…</span>
        </div>
      ) : error ? (
        <div className="bg-red-900/20 border border-red-800/30 rounded-2xl p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
          <p className="text-red-300 text-sm">{error}</p>
          <button onClick={load} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-sm">Retry</button>
        </div>
      ) : labs.length === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-12 text-center space-y-4">
          <FlaskConical className="w-12 h-12 text-slate-600 mx-auto" />
          <p className="text-slate-400 font-medium">No labs assigned yet</p>
          <p className="text-slate-500 text-sm">Your instructor hasn't posted any lab assignments for this course yet. Check back later.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {labs.map(lab => {
            const isGraded = lab.submission?.status === 'graded';
            const isSubmitted = lab.submission?.submitted;
            return (
              <div key={lab.id} className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs px-2 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full font-medium">
                          {lab.categoryName}
                        </span>
                        {isGraded && (
                          <span className="text-xs px-2 py-0.5 bg-blue-500/20 text-blue-400 border border-blue-500/30 rounded-full font-medium">
                            Graded: {lab.submission!.points}/{lab.submission!.maxPoints} pts
                          </span>
                        )}
                        {isSubmitted && !isGraded && (
                          <span className="text-xs px-2 py-0.5 bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-full font-medium">
                            Submitted
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-slate-100">{lab.title}</h3>
                      <p className="text-slate-400 text-xs mt-1">Due {formatDate(lab.dueDate)} · {lab.maxPoints} pts</p>
                      {lab.description && (
                        <p className="text-slate-400 text-sm mt-2 leading-relaxed">{lab.description}</p>
                      )}
                    </div>
                  </div>
                </div>
                <div className="border-t border-slate-700/60 px-5 py-4 flex items-center gap-3 bg-slate-900/30">
                  <a href={lab.labUrl} target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-semibold transition-colors">
                    <ExternalLink className="w-4 h-4" />
                    Launch Lab →
                  </a>
                  <button onClick={() => navigate(`/assignments`)}
                    className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-xl text-sm transition-colors">
                    Submit in Assignments
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
