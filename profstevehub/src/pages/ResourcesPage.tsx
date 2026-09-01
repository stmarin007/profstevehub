import { useEffect, useState } from 'react';
import { FolderOpen, Download, ExternalLink, FileText, Link2, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react';
import { useAuthStore } from '../store';

interface Resource {
  resourceId: string; courseId: string; title: string; description: string;
  type: 'file' | 'link' | 'text'; url: string | null; content: string | null;
  category: string; createdAt: string;
}

function ResourceCard({ r }: { r: Resource }) {
  const [expanded, setExpanded] = useState(false);
  const isText = r.type === 'text';
  const isFile = r.type === 'file';
  const isLink = r.type === 'link';

  return (
    <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-4 hover:border-slate-600 transition-colors">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5
          bg-blue-500/10 border border-blue-500/20">
          {isFile && <Download className="w-4 h-4 text-blue-400" />}
          {isLink && <Link2 className="w-4 h-4 text-emerald-400" />}
          {isText && <FileText className="w-4 h-4 text-violet-400" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-slate-100 text-sm">{r.title}</h3>
            <span className={`text-xs px-1.5 py-0.5 rounded border font-medium
              ${isFile ? 'bg-blue-500/10 text-blue-400 border-blue-500/30' :
                isLink ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
                         'bg-violet-500/10 text-violet-400 border-violet-500/30'}`}>
              {isFile ? 'File' : isLink ? 'Link' : 'Text'}
            </span>
          </div>
          {r.description && <p className="text-slate-400 text-xs mt-1">{r.description}</p>}

          {isText && r.content && (
            <div className="mt-2">
              <button onClick={() => setExpanded(e => !e)}
                className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300 transition-colors">
                {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                {expanded ? 'Collapse' : 'Read'}
              </button>
              {expanded && (
                <div className="mt-2 p-3 bg-slate-900/60 border border-slate-700 rounded-lg text-xs text-slate-300 whitespace-pre-wrap">
                  {r.content}
                </div>
              )}
            </div>
          )}

          {(isFile || isLink) && r.url && (
            <a href={r.url} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 mt-2 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors">
              {isFile ? <Download className="w-3 h-3" /> : <ExternalLink className="w-3 h-3" />}
              {isFile ? 'Download' : 'Open Link'}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResourcesPage() {
  const { activeSection, instructorView, user } = useAuthStore();
  const isInstructor = user?.role === 'instructor';
  const courseId = isInstructor
    ? (instructorView === 'all' ? 'sec-cy1-f26' : instructorView)
    : (activeSection?.sectionId ?? '');

  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading]     = useState(true);

  async function load() {
    if (!courseId) { setLoading(false); return; }
    setLoading(true);
    try {
      const r = await fetch(`/api/student/resources?courseId=${courseId}`);
      if (r.ok) { const d = await r.json(); setResources(d.resources ?? []); }
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [courseId]);

  const categories = [...new Set(resources.map(r => r.category))].sort();

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FolderOpen className="w-6 h-6 text-blue-400" />
          <div>
            <h1 className="text-2xl font-bold text-slate-100">Resources</h1>
            <p className="text-slate-400 text-sm">{resources.length} resources available</p>
          </div>
        </div>
        <button onClick={load} className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-700 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw className="w-6 h-6 animate-spin text-blue-400 mr-2" />
          <span className="text-slate-400">Loading resources…</span>
        </div>
      ) : resources.length === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-2xl p-12 text-center space-y-3">
          <FolderOpen className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-slate-400 font-medium">No resources published yet</p>
          <p className="text-slate-600 text-sm">Your instructor will publish files, links, and guides here.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {categories.map(cat => (
            <div key={cat}>
              <div className="flex items-center gap-2 mb-3">
                <FolderOpen className="w-4 h-4 text-slate-500" />
                <h2 className="font-bold text-slate-300 text-sm uppercase tracking-wider">{cat}</h2>
                <div className="flex-1 h-px bg-slate-700" />
              </div>
              <div className="space-y-2">
                {resources.filter(r => r.category === cat).map(r => (
                  <ResourceCard key={r.resourceId} r={r} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
