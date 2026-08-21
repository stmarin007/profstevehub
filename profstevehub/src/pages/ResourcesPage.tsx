import { useState } from 'react';
import { FolderOpen, FileText, Download, ExternalLink, Lock, ChevronDown, ChevronUp } from 'lucide-react';

interface Resource {
  id: string;
  name: string;
  type: 'guide' | 'reference' | 'cheatsheet' | 'pdf' | 'external';
  description: string;
  protected: boolean;
  icon: 'file' | 'download' | 'external';
}

interface Category {
  id: string;
  label: string;
  resources: Resource[];
}

const CATEGORIES: Category[] = [
  {
    id: 'tools',
    label: 'Tools & Software',
    resources: [
      { id: 'r1', name: 'Kali Linux Setup Guide', type: 'guide', description: 'Step-by-step VM configuration for the course lab environment. Includes network adapter settings and tool pre-installation.', protected: false, icon: 'file' },
      { id: 'r2', name: 'Wireshark Quick Reference', type: 'cheatsheet', description: 'Common filters, capture settings, and protocol dissection tips for network traffic analysis exercises.', protected: false, icon: 'download' },
      { id: 'r3', name: 'Metasploit Cheatsheet', type: 'cheatsheet', description: 'Module search, exploit setup, payload selection, and post-exploitation commands. Module 4+ only.', protected: true, icon: 'download' },
    ],
  },
  {
    id: 'references',
    label: 'Course References',
    resources: [
      { id: 'r4', name: 'PenTest+ Exam Objectives', type: 'reference', description: 'Official CompTIA PT0-003 exam domains and objectives. Use this to guide your study priorities throughout the course.', protected: false, icon: 'external' },
      { id: 'r5', name: 'PTES Methodology', type: 'reference', description: 'Penetration Testing Execution Standard full methodology reference. Aligns with course phases.', protected: false, icon: 'external' },
      { id: 'r6', name: 'CVSS Scoring Guide', type: 'reference', description: 'CVSS v3.1 scoring rubric and calculator reference for vulnerability severity assessment assignments.', protected: false, icon: 'external' },
    ],
  },
  {
    id: 'custom',
    label: 'Custom Labs',
    resources: [
      { id: 'r7', name: 'Windows Forensics Commands', type: 'pdf', description: 'Prof. Steve custom reference for Windows artifact collection, registry analysis, and event log parsing during post-exploitation exercises.', protected: true, icon: 'download' },
    ],
  },
];

const TYPE_COLORS: Record<string, string> = {
  guide: 'bg-blue-500/20 text-blue-400',
  reference: 'bg-indigo-500/20 text-indigo-400',
  cheatsheet: 'bg-cyan-500/20 text-cyan-400',
  pdf: 'bg-red-500/20 text-red-400',
  external: 'bg-emerald-500/20 text-emerald-400',
};

function ResourceIcon({ icon }: { icon: Resource['icon'] }) {
  const cls = 'w-5 h-5 text-slate-400';
  if (icon === 'download') return <Download className={cls} />;
  if (icon === 'external') return <ExternalLink className={cls} />;
  return <FileText className={cls} />;
}

function CategorySection({ category }: { category: Category }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="rounded-xl bg-slate-800 border border-slate-700 overflow-hidden">
      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-4 hover:bg-slate-700/50 transition-colors">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-blue-400" />
          <span className="text-slate-100 font-semibold text-sm">{category.label}</span>
          <span className="text-xs text-slate-500 ml-1">{category.resources.length} items</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
      </button>
      {open && (
        <div className="border-t border-slate-700 divide-y divide-slate-700/50">
          {category.resources.map(res => (
            <div key={res.id} className="p-4 flex items-start gap-4">
              <div className="shrink-0 w-9 h-9 rounded-lg bg-slate-700 flex items-center justify-center">
                <ResourceIcon icon={res.icon} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-0.5">
                  <h3 className="text-slate-100 font-medium text-sm">{res.name}</h3>
                  <span className={"text-xs px-1.5 py-0.5 rounded font-medium " + (TYPE_COLORS[res.type] || 'bg-slate-700 text-slate-400')}>{res.type}</span>
                  {res.protected && (
                    <span className="flex items-center gap-1 text-xs text-slate-500">
                      <Lock className="w-3 h-3" />Authenticated download
                    </span>
                  )}
                </div>
                <p className="text-slate-400 text-xs leading-relaxed">{res.description}</p>
              </div>
              <button className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-700 hover:bg-slate-600 text-slate-100 transition-colors whitespace-nowrap">
                <ResourceIcon icon={res.icon} />
                {res.icon === 'download' ? 'Download' : res.icon === 'external' ? 'Open' : 'View'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ResourcesPage() {
  return (
    <div className="p-4 md:p-6 space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <FolderOpen className="w-6 h-6 text-blue-400" />
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Resources</h1>
          <p className="text-slate-400 text-sm">Course materials, references, and tools</p>
        </div>
      </div>
      <div className="space-y-4">
        {CATEGORIES.map(cat => <CategorySection key={cat.id} category={cat} />)}
      </div>
    </div>
  );
}
