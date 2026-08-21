import {
  MOCK_SCHEDULE, MOCK_MODULES, MOCK_ANNOUNCEMENTS,
  MOCK_POINT_EVENTS, MOCK_MILESTONES, POINT_CATEGORIES,
} from '../mock-data';

export interface SearchResult {
  id: string;
  title: string;
  preview: string;       // snippet showing context around match
  category: string;      // e.g. "Schedule", "Module", "Extra Points"
  categoryColor: string; // Tailwind classes
  route: string;         // navigation target
  matchIndex: number;    // char index of match in preview for highlight
  matchLength: number;
}

// ── Build a flat index from all mock data ──────────────────────────────────

interface IndexEntry {
  id: string;
  title: string;
  body: string;      // searchable text
  preview: string;   // what to show in result
  category: string;
  categoryColor: string;
  route: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  'Schedule':     'bg-blue-500/20 text-blue-300 border-blue-500/30',
  'Module':       'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  'Lab':          'bg-teal-500/20 text-teal-300 border-teal-500/30',
  'Assignment':   'bg-amber-500/20 text-amber-300 border-amber-500/30',
  'Announcement': 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  'Extra Points': 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  'Milestone':    'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
  'Resource':     'bg-slate-500/20 text-slate-300 border-slate-500/30',
  'Page':         'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  'Help':         'bg-slate-500/20 text-slate-300 border-slate-500/30',
};

function buildIndex(): IndexEntry[] {
  const entries: IndexEntry[] = [];

  // Pages
  const pages = [
    { id: 'pg-home',    title: 'Home',         body: 'home dashboard continue learning today due soon announcements course overview', route: '/home' },
    { id: 'pg-sched',   title: 'Schedule',     body: 'schedule calendar today this week month upcoming class meetings deadlines', route: '/schedule' },
    { id: 'pg-learn',   title: 'Learn',        body: 'learn modules lessons course content explore practice build reflect', route: '/learn' },
    { id: 'pg-labs',    title: 'Labs',         body: 'labs lab exercises hands-on practice environment kali metasploit nmap', route: '/labs' },
    { id: 'pg-assign',  title: 'Assignments',  body: 'assignments submit canvas deliverables due dates rubric', route: '/assignments' },
    { id: 'pg-res',     title: 'Resources',    body: 'resources downloads references setup guides tools software cheatsheet', route: '/resources' },
    { id: 'pg-pts',     title: 'Extra Points', body: 'extra points score total earned kahoot participation milestones elite defender rewards', route: '/extra-points' },
    { id: 'pg-help',    title: 'Help',         body: 'help question private ask professor technical issue faq support', route: '/help' },
  ];
  pages.forEach((p) => entries.push({ ...p, preview: p.body, category: 'Page', categoryColor: CATEGORY_COLORS['Page'] }));

  // Schedule items
  MOCK_SCHEDULE.forEach((s) => {
    const when = new Date(s.startsAt).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    entries.push({
      id: s.itemId,
      title: s.title,
      body: `${s.title} ${s.description ?? ''} ${s.type} ${when}`,
      preview: `${s.type} · ${when}${s.dueAt ? ' · Due ' + new Date(s.dueAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''}`,
      category: 'Schedule',
      categoryColor: CATEGORY_COLORS['Schedule'],
      route: '/schedule',
    });
  });

  // Modules
  MOCK_MODULES.forEach((m) => {
    entries.push({
      id: m.moduleId,
      title: `Module ${m.number}: ${m.title}`,
      body: `${m.title} ${m.description} module ${m.phase} lesson`,
      preview: m.description,
      category: 'Module',
      categoryColor: CATEGORY_COLORS['Module'],
      route: '/learn',
    });
  });

  // Announcements
  MOCK_ANNOUNCEMENTS.forEach((a) => {
    entries.push({
      id: a.id,
      title: a.title,
      body: `${a.title} ${a.body} announcement`,
      preview: a.body,
      category: 'Announcement',
      categoryColor: CATEGORY_COLORS['Announcement'],
      route: '/home',
    });
  });

  // Extra point events
  MOCK_POINT_EVENTS.forEach((e) => {
    const cat = POINT_CATEGORIES[e.category];
    entries.push({
      id: e.id,
      title: e.label,
      body: `${e.label} ${cat.label} ${e.note ?? ''} points extra ${e.points}`,
      preview: `${cat.emoji} ${cat.label} · +${e.points} pts${e.note ? ' · ' + e.note : ''}`,
      category: 'Extra Points',
      categoryColor: CATEGORY_COLORS['Extra Points'],
      route: '/extra-points',
    });
  });

  // Milestones
  MOCK_MILESTONES.forEach((m) => {
    entries.push({
      id: `ms-${m.threshold}`,
      title: `${m.icon} ${m.label}`,
      body: `${m.label} milestone ${m.threshold} points extra elite defender reward achievement`,
      preview: `Milestone at ${m.threshold} pts · ${m.unlocked ? '✓ Unlocked' : 'Locked'}${m.label === 'Elite Defender' ? ' · +5% final grade reward' : ''}`,
      category: 'Milestone',
      categoryColor: CATEGORY_COLORS['Milestone'],
      route: '/extra-points',
    });
  });

  // Mock labs
  const labs = [
    { id: 'lab1', title: 'Lab 1.1 — Legal & Ethical Framework Review', desc: 'Explore engagement rules, legal frameworks, scope definition, and ethical guidelines for penetration testing.' },
    { id: 'lab2', title: 'Lab 2.1 — Passive OSINT with Maltego', desc: 'Use Maltego to gather passive intelligence about a target organization without direct interaction.' },
    { id: 'lab3', title: 'Lab 3.1 — Nmap Deep Dive', desc: 'Advanced port scanning, service detection, OS fingerprinting, and NSE scripting with Nmap.' },
  ];
  labs.forEach((l) => entries.push({
    id: l.id, title: l.title, body: `${l.title} ${l.desc} lab hands-on kali linux`, preview: l.desc,
    category: 'Lab', categoryColor: CATEGORY_COLORS['Lab'], route: '/labs',
  }));

  // Mock assignments
  const assignments = [
    { id: 'a1', title: 'Assignment #1: Scope & Rules of Engagement', desc: 'Write a professional Rules of Engagement document for a simulated engagement. Due this week.' },
    { id: 'a2', title: 'Assignment #2: Reconnaissance Report',         desc: 'Document your OSINT findings and passive reconnaissance methodology in a structured report.' },
    { id: 'a3', title: 'Assignment #3: Vulnerability Assessment',      desc: 'Perform a vulnerability scan and produce a risk-ranked findings report.' },
  ];
  assignments.forEach((a) => entries.push({
    id: a.id, title: a.title, body: `${a.title} ${a.desc} assignment submit canvas`, preview: a.desc,
    category: 'Assignment', categoryColor: CATEGORY_COLORS['Assignment'], route: '/assignments',
  }));

  // Mock resources
  const resources = [
    { id: 'r1', title: 'Kali Linux Setup Guide',      desc: 'Step-by-step installation and configuration for your Kali Linux lab environment.' },
    { id: 'r2', title: 'Nmap Quick Reference',         desc: 'Common Nmap flags, scan types, and NSE script usage cheatsheet.' },
    { id: 'r3', title: 'Metasploit Cheatsheet',        desc: 'Essential Metasploit commands, module search, exploit workflow, and post-exploitation basics.' },
    { id: 'r4', title: 'PenTest+ Exam Objectives',     desc: 'Official CompTIA PenTest+ PT0-003 exam objectives and domain breakdown.' },
    { id: 'r5', title: 'CVSS Scoring Guide',           desc: 'How to calculate CVSS v3.1 base scores for vulnerability severity ratings.' },
  ];
  resources.forEach((r) => entries.push({
    id: r.id, title: r.title, body: `${r.title} ${r.desc} resource download reference`, preview: r.desc,
    category: 'Resource', categoryColor: CATEGORY_COLORS['Resource'], route: '/resources',
  }));

  return entries;
}

const INDEX = buildIndex();

// ── Search function ────────────────────────────────────────────────────────

export function search(query: string): SearchResult[] {
  if (!query || query.trim().length < 2) return [];
  const q = query.toLowerCase().trim();

  const scored: Array<{ entry: IndexEntry; score: number; matchIn: 'title' | 'body' }> = [];

  for (const entry of INDEX) {
    const titleLower = entry.title.toLowerCase();
    const bodyLower = entry.body.toLowerCase();
    const previewLower = entry.preview.toLowerCase();

    const titleIdx = titleLower.indexOf(q);
    const bodyIdx = bodyLower.indexOf(q);
    const previewIdx = previewLower.indexOf(q);

    if (titleIdx === -1 && bodyIdx === -1) continue;

    let score = 0;
    if (titleIdx !== -1) score += 10;
    if (previewIdx !== -1) score += 5;
    if (bodyIdx !== -1) score += 2;

    scored.push({ entry, score, matchIn: titleIdx !== -1 ? 'title' : 'body' });
  }

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, 12).map(({ entry }) => {
    // Find match location in preview for highlighting
    const previewLower = entry.preview.toLowerCase();
    const titleLower = entry.title.toLowerCase();
    const matchInPreview = previewLower.indexOf(q);
    const matchInTitle = titleLower.indexOf(q);

    return {
      id: entry.id,
      title: entry.title,
      preview: entry.preview,
      category: entry.category,
      categoryColor: entry.categoryColor,
      route: entry.route,
      matchIndex: matchInPreview,
      matchLength: q.length,
      // pass title match for rendering
      titleMatchIndex: matchInTitle,
      titleMatchLength: q.length,
    } as SearchResult & { titleMatchIndex: number; titleMatchLength: number };
  });
}

export type { IndexEntry };
