// Mock data and types for the preview
export type Role = 'student' | 'instructor';

export interface User {
  userId: string;
  username: string;       // pseudonymous: psh-cy1-017
  firstName: string;      // real name — only visible to instructor
  lastName: string;
  role: Role;
  enrolledSections: string[]; // sectionIds — students may be in multiple
}

export interface CourseSection {
  sectionId: string;
  courseCode: string;
  crn: string;
  title: string;
  term: string;
  instructor: string;
  description: string;
  format: 'face-to-face' | 'hybrid' | 'online';
  meetingDays: string;     // e.g. 'Saturdays'
  meetingTime: string;     // e.g. '1:00 PM – 5:50 PM'
  startDate: string;
  endDate: string;
  weeks: number;
  location: string;
}

export interface ScheduleItem {
  itemId: string;
  sectionId: string;   // course this item belongs to
  type: 'class' | 'assignment' | 'lab' | 'assessment' | 'office-hours' | 'milestone' | 'announcement';
  title: string;
  startsAt: string;
  dueAt?: string;
  description?: string;
  estimatedMinutes?: number;
  changeStatus?: 'updated' | 'important';
}

export interface Module {
  moduleId: string;
  sectionId: string;   // course this module belongs to
  number: number;
  title: string;
  phase: 'explore' | 'learn' | 'practice' | 'build' | 'reflect';
  description: string;
  lessonCount: number;
  completed: number;
  locked: boolean;
}

export interface Announcement {
  id: string;
  sectionId: string;   // course this announcement belongs to
  title: string;
  body: string;
  importance: 'info' | 'warning' | 'critical';
  publishAt: string;
}

// ─── Mock Data ───────────────────────────────────────────────────────────────

export const MOCK_USER: User = {
  userId: 'usr-001',
  username: 'psh-cy1-017',
  firstName: 'Alex',
  lastName: 'Rivera',
  role: 'student',
  enrolledSections: ['sec-cy1-f26', 'sec-ns1-f26'],
};

export const MOCK_INSTRUCTOR: User = {
  userId: 'usr-000',
  username: 'psh-inst-001',
  firstName: 'Steve',
  lastName: 'Marin',
  role: 'instructor',
  enrolledSections: ['sec-cy1-f26', 'sec-ns1-f26'],
};

export const MOCK_STUDENTS: Array<User & { enrolledAt: string; lastLogin: string; status: 'active' | 'disabled' }> = [
  { userId: 'usr-001', username: 'psh-cy1-017', firstName: 'Alex',   lastName: 'Rivera', role: 'student', enrolledSections: ['sec-cy1-f26', 'sec-ns1-f26'], enrolledAt: 'Aug 18, 2026', lastLogin: '1 hour ago',  status: 'active' },
  { userId: 'usr-002', username: 'psh-cy1-003', firstName: 'Jordan', lastName: 'Kim',    role: 'student', enrolledSections: ['sec-cy1-f26'],                enrolledAt: 'Aug 19, 2026', lastLogin: '3 hours ago', status: 'active' },
  { userId: 'usr-003', username: 'psh-cy1-021', firstName: 'Taylor', lastName: 'Nguyen', role: 'student', enrolledSections: ['sec-cy1-f26', 'sec-ns1-f26'], enrolledAt: 'Aug 20, 2026', lastLogin: 'Yesterday',   status: 'active' },
  { userId: 'usr-004', username: 'psh-cy1-009', firstName: 'Morgan', lastName: 'Chen',   role: 'student', enrolledSections: ['sec-ns1-f26'],                enrolledAt: 'Aug 18, 2026', lastLogin: '5 days ago',  status: 'disabled' },
  { userId: 'usr-005', username: 'psh-cy1-014', firstName: 'Casey',  lastName: 'Patel',  role: 'student', enrolledSections: ['sec-cy1-f26'],                enrolledAt: 'Aug 21, 2026', lastLogin: 'Just now',    status: 'active' },
];

export const MOCK_SECTION: CourseSection = {
  sectionId: 'sec-cy1-f26', courseCode: 'CYBR 4310', crn: '16827', title: 'Penetration Testing',
  term: 'Fall 2026', instructor: 'Prof. Steve',
  description: 'Advanced penetration testing methodology aligned with CompTIA PenTest+ (PT0-003). Covers planning, reconnaissance, exploitation, reporting, and scripting.',
  format: 'face-to-face', meetingDays: 'Saturdays', meetingTime: '1:00 PM – 5:50 PM',
  startDate: '2026-08-29', endDate: '2026-12-12', weeks: 16, location: 'Collin College — Room TBD',
};

export const MOCK_SECTION_NS: CourseSection = {
  sectionId: 'sec-ns1-f26', courseCode: 'ITSY 2301', crn: '16826', title: 'Firewalls and Network Security',
  term: 'Fall 2026', instructor: 'Prof. Steve',
  description: 'Fundamentals of network security including firewalls, VPNs, IDS/IPS, PKI, and incident response. Textbook: Networking Security, Firewalls, and VPNs 4th Ed. (Jones & Bartlett).',
  format: 'hybrid', meetingDays: 'Tuesdays & Thursdays', meetingTime: '6:00 PM – 8:50 PM',
  startDate: '2026-08-25', endDate: '2026-10-15', weeks: 8, location: 'Collin College — Room TBD / Microsoft Teams',
};

export const MOCK_SECTION_OS: CourseSection = {
  sectionId: 'sec-os1-f26', courseCode: 'ITSY 1371', crn: '17563 · Sec 20002', title: 'OSINT and Introductory Security Analysis',
  term: 'Fall 2026', instructor: 'Prof. Steve',
  description: 'Open-source intelligence (OSINT) collection, source validation, media and geographic analysis, social media and identity research, TTP-based threat assessment, business impact analysis and leadership reporting. Textbook: OSINT Techniques, 11th Ed.',
  format: 'face-to-face', meetingDays: 'Tuesdays & Thursdays', meetingTime: '6:00 PM – 9:50 PM',
  startDate: '2026-10-20', endDate: '2026-12-11', weeks: 8, location: 'Collin College — IT306',
};

export const MOCK_SECTION_TEST: CourseSection = {
  sectionId: 'sec-test-f26', courseCode: 'TEST 101', crn: '00000', title: 'Sandbox / Testing',
  term: 'Fall 2026', instructor: 'Prof. Steve',
  description: 'Internal sandbox course for testing features with test student accounts. Not a real class.',
  format: 'face-to-face', meetingDays: 'N/A', meetingTime: 'N/A',
  startDate: '2026-01-01', endDate: '2099-12-31', weeks: 0, location: 'N/A',
};

export const ALL_SECTIONS: CourseSection[] = [MOCK_SECTION, MOCK_SECTION_NS, MOCK_SECTION_OS, MOCK_SECTION_TEST];

/** Flat list of { sectionId, label } — single source of truth for every course selector/filter */
export const COURSE_OPTIONS = ALL_SECTIONS.map(s => ({ sectionId: s.sectionId, label: s.courseCode }));

/** Flat list of all course IDs — use for 'all' expansions instead of hardcoding IDs */
export const ALL_COURSE_IDS = ALL_SECTIONS.map(s => s.sectionId);

const now = new Date();
const d = (offsetDays: number, h = 9, m = 0) => {
  const dt = new Date(now); dt.setDate(dt.getDate() + offsetDays); dt.setHours(h, m, 0, 0); return dt.toISOString();
};

const CY = 'sec-cy1-f26';
const NS = 'sec-ns1-f26';

// ── Schedule ─────────────────────────────────────────────────────────────────
export const MOCK_SCHEDULE: ScheduleItem[] = [
  // CYBR 4310
  { itemId: 's1', sectionId: CY, type: 'class',       title: 'Module 2: Reconnaissance Techniques',         startsAt: d(0, 13),    estimatedMinutes: 290 },
  { itemId: 's2', sectionId: CY, type: 'lab',          title: 'Lab 2.1 — Passive OSINT with Maltego',        startsAt: d(1, 9),     dueAt: d(5, 23, 59), estimatedMinutes: 60 },
  { itemId: 's3', sectionId: CY, type: 'assignment',   title: 'Assignment #1: Scope & Rules of Engagement',  startsAt: d(-5),       dueAt: d(4, 23, 59), description: 'Write a professional RoE document.', changeStatus: 'updated' },
  { itemId: 's4', sectionId: CY, type: 'class',        title: 'Module 3: Scanning & Enumeration',            startsAt: d(7, 13),    estimatedMinutes: 290 },
  { itemId: 's5', sectionId: CY, type: 'office-hours', title: 'Office Hours — Prof. Steve',                  startsAt: d(3, 14),    estimatedMinutes: 60 },
  { itemId: 's6', sectionId: CY, type: 'assessment',   title: 'Quiz 1: Planning & Scoping',                  startsAt: d(7, 15),    estimatedMinutes: 30, changeStatus: 'important' },
  { itemId: 's7', sectionId: CY, type: 'milestone',    title: 'Week 3 Checkpoint',                           startsAt: d(8),        description: 'All Module 1–2 labs must be submitted.' },
  { itemId: 's8', sectionId: CY, type: 'lab',          title: 'Lab 3.1 — Nmap Deep Dive',                    startsAt: d(9, 9),     dueAt: d(12, 23, 59) },
  // ITSY 2301
  { itemId: 'n1', sectionId: NS, type: 'class',        title: 'Ch. 3: Packet Filtering Fundamentals',        startsAt: d(0, 18),    estimatedMinutes: 170 },
  { itemId: 'n2', sectionId: NS, type: 'lab',          title: 'Lab 3 — ACL Implementation Exercise',         startsAt: d(0, 20),    dueAt: d(2, 23, 59), estimatedMinutes: 45 },
  { itemId: 'n3', sectionId: NS, type: 'class',        title: 'Ch. 4: Network Address Translation (NAT)',     startsAt: d(2, 18),    estimatedMinutes: 170 },
  { itemId: 'n4', sectionId: NS, type: 'assignment',   title: 'Assignment #2: Firewall Policy Design',        startsAt: d(-3),       dueAt: d(5, 23, 59), description: 'Design a complete firewall rule set for a small enterprise network.', changeStatus: 'updated' },
  { itemId: 'n5', sectionId: NS, type: 'office-hours', title: 'Office Hours — Virtual (Teams)',               startsAt: d(1, 17),    estimatedMinutes: 60 },
  { itemId: 'n6', sectionId: NS, type: 'assessment',   title: 'Quiz 2: Firewalls & Packet Filtering',         startsAt: d(4, 18),    estimatedMinutes: 30, changeStatus: 'important' },
  { itemId: 'n7', sectionId: NS, type: 'milestone',    title: 'Midpoint Check — Chapters 1–4',                startsAt: d(5),        description: 'All labs through Ch. 4 must be completed.' },
  { itemId: 'n8', sectionId: NS, type: 'class',        title: 'Ch. 5: Proxy Servers & Content Filtering',    startsAt: d(7, 18),    estimatedMinutes: 170 },
];

// ── Modules ───────────────────────────────────────────────────────────────────
export const MOCK_MODULES: Module[] = [
  // CYBR 4310
  { moduleId: 'm1', sectionId: CY, number: 1, title: 'Planning & Scoping',     phase: 'learn',    description: 'Define engagement rules, legal frameworks, and scoping methodologies.', lessonCount: 5, completed: 5, locked: false },
  { moduleId: 'm2', sectionId: CY, number: 2, title: 'Reconnaissance',          phase: 'learn',    description: 'Passive and active information gathering using OSINT and network tools.', lessonCount: 6, completed: 2, locked: false },
  { moduleId: 'm3', sectionId: CY, number: 3, title: 'Scanning & Enumeration',  phase: 'practice', description: 'Port scanning, service fingerprinting, and vulnerability identification.', lessonCount: 7, completed: 0, locked: false },
  { moduleId: 'm4', sectionId: CY, number: 4, title: 'Exploitation',            phase: 'build',    description: 'Exploit common vulnerabilities using Metasploit and manual techniques.', lessonCount: 8, completed: 0, locked: true },
  { moduleId: 'm5', sectionId: CY, number: 5, title: 'Post-Exploitation',       phase: 'build',    description: 'Lateral movement, privilege escalation, and persistence mechanisms.', lessonCount: 6, completed: 0, locked: true },
  { moduleId: 'm6', sectionId: CY, number: 6, title: 'Reporting',               phase: 'reflect',  description: 'Write professional penetration test reports for technical and executive audiences.', lessonCount: 4, completed: 0, locked: true },
  // ITSY 2301
  { moduleId: 'n1', sectionId: NS, number: 1, title: 'Network Security Foundations',  phase: 'learn',    description: 'CIA triad, threat landscape, and security frameworks for network defense.', lessonCount: 4, completed: 4, locked: false },
  { moduleId: 'n2', sectionId: NS, number: 2, title: 'Firewalls & Packet Filtering',  phase: 'learn',    description: 'Firewall types, stateful inspection, ACLs, and rule design principles.', lessonCount: 5, completed: 3, locked: false },
  { moduleId: 'n3', sectionId: NS, number: 3, title: 'NAT & Proxy Servers',           phase: 'practice', description: 'NAT/PAT, proxy architectures, content filtering, and DMZ design.', lessonCount: 4, completed: 0, locked: false },
  { moduleId: 'n4', sectionId: NS, number: 4, title: 'VPNs & Encryption',             phase: 'build',    description: 'IPSec, SSL/TLS VPNs, encryption algorithms, and PKI fundamentals.', lessonCount: 6, completed: 0, locked: true },
  { moduleId: 'n5', sectionId: NS, number: 5, title: 'IDS/IPS & Monitoring',          phase: 'build',    description: 'Intrusion detection/prevention, SIEM basics, and traffic analysis.', lessonCount: 5, completed: 0, locked: true },
  { moduleId: 'n6', sectionId: NS, number: 6, title: 'Incident Response & Policy',    phase: 'reflect',  description: 'IR lifecycle, security policies, compliance frameworks, and emerging threats.', lessonCount: 4, completed: 0, locked: true },
];


export interface PointEvent {
  id: string;
  sectionId: string;       // which course section this belongs to
  studentUsername: string; // which student earned it (pseudonymous)
  category: 'kahoot' | 'participation' | 'question' | 'bonus' | 'challenge';
  label: string;
  points: number;
  awardedAt: string;
  note?: string;
}

export interface PointMilestone {
  threshold: number;
  label: string;
  icon: string;
  unlocked: boolean;
}

export const POINT_CATEGORIES: Record<PointEvent['category'], { label: string; color: string; emoji: string }> = {
  kahoot:        { label: 'Kahoot!',       color: 'bg-purple-500/20 text-purple-300 border-purple-500/30',  emoji: '🎮' },
  participation: { label: 'Participation', color: 'bg-blue-500/20 text-blue-300 border-blue-500/30',        emoji: '🙋' },
  question:      { label: 'Great Answer',  color: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',        emoji: '💡' },
  bonus:         { label: 'Bonus',         color: 'bg-amber-500/20 text-amber-300 border-amber-500/30',     emoji: '⭐' },
  challenge:     { label: 'Challenge',     color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30', emoji: '🏆' },
};

export const MOCK_POINT_EVENTS: PointEvent[] = [
  { id: 'p1', sectionId: 'sec-cy1-f26', studentUsername: 'psh-cy1-017', category: 'kahoot',        label: 'Kahoot! — Module 1 Review',           points: 5,  awardedAt: d(-1, 19), note: '2nd place!' },
  { id: 'p2', sectionId: 'sec-cy1-f26', studentUsername: 'psh-cy1-017', category: 'participation', label: 'Active participation — Class #3',      points: 3,  awardedAt: d(-3, 19) },
  { id: 'p3', sectionId: 'sec-cy1-f26', studentUsername: 'psh-cy1-017', category: 'question',      label: 'Best answer: TCP handshake question',  points: 2,  awardedAt: d(-3, 19), note: 'Excellent explanation' },
  { id: 'p4', sectionId: 'sec-cy1-f26', studentUsername: 'psh-cy1-017', category: 'kahoot',        label: 'Kahoot! — Networking 101',             points: 10, awardedAt: d(-8, 18, 45), note: '1st place 🏆' },
  { id: 'p5', sectionId: 'sec-cy1-f26', studentUsername: 'psh-cy1-017', category: 'participation', label: 'Active participation — Class #2',      points: 3,  awardedAt: d(-10, 19) },
  { id: 'p6', sectionId: 'sec-cy1-f26', studentUsername: 'psh-cy1-017', category: 'bonus',         label: 'Early submission bonus — Lab 1.1',     points: 5,  awardedAt: d(-12, 10) },
  { id: 'p7', sectionId: 'sec-cy1-f26', studentUsername: 'psh-cy1-017', category: 'question',      label: 'Answered: What is a CVE?',             points: 2,  awardedAt: d(-14, 18, 50) },
  { id: 'p8', sectionId: 'sec-cy1-f26', studentUsername: 'psh-cy1-017', category: 'challenge',     label: 'Weekly challenge — Cipher decode',     points: 8,  awardedAt: d(-16, 20), note: 'First to solve it!' },
];

export const MOCK_MILESTONES: PointMilestone[] = [
  { threshold: 5,   label: 'First Points!',    icon: '🌱', unlocked: true },
  { threshold: 15,  label: 'Getting Started',  icon: '🔓', unlocked: true },
  { threshold: 25,  label: 'On a Roll',        icon: '🔥', unlocked: true },
  { threshold: 38,  label: 'Point Collector',  icon: '⭐', unlocked: true },
  { threshold: 50,  label: 'Half Century',     icon: '🎯', unlocked: false },
  { threshold: 75,  label: 'Sharp Hacker',     icon: '💻', unlocked: false },
  { threshold: 100, label: 'Elite Defender',   icon: '🏆', unlocked: false },
];

export const MOCK_ANNOUNCEMENTS: Announcement[] = [
  // CYBR 4310
  { id: 'a1', sectionId: CY, title: 'Quiz 1 moved to next Saturday', body: 'Due to the lab environment update, Quiz 1 has been rescheduled to Week 3 class time. Check the updated schedule.', importance: 'warning', publishAt: d(-1) },
  { id: 'a2', sectionId: CY, title: 'Welcome to CYBR 4310 — Fall 2026!', body: 'Great to have everyone here. Please review the syllabus and ensure your Kali Linux environment is set up before our first class on Aug 29.', importance: 'info', publishAt: d(-7) },
  // ITSY 2301
  { id: 'b1', sectionId: NS, title: 'Week 3 class is VIRTUAL (Teams)', body: 'Reminder: Week 3 (Sep 8 Tue + Sep 10 Thu) is fully virtual. Join via the Microsoft Teams link in your email. No in-person attendance required.', importance: 'warning', publishAt: d(-1) },
  { id: 'b2', sectionId: NS, title: 'Welcome to ITSY 2301 — Fall 2026!', body: 'Welcome! This is an 8-week hybrid course. Please review the hybrid schedule carefully — some weeks are in-person and some are virtual via Teams. Textbook access required by Week 1.', importance: 'info', publishAt: d(-5) },
];

