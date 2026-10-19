import { useState, useMemo, useRef, useEffect } from 'react';
import {
  CalendarDays, MapPin, Clock, BookOpen, FlaskConical,
  Pencil, X, Check, ChevronDown, ChevronUp,
  Wifi, Users, GraduationCap, Star, ChevronLeft, ChevronRight,
  Copy, Table2, LayoutGrid, CheckCheck,
} from 'lucide-react';
import { useAuthStore } from '../store';
import { cn } from '../lib';

// ── Types ──────────────────────────────────────────────────────────────────
type Format = 'in-person' | 'virtual' | 'online';
type CalView = 'week' | 'month';

interface Session {
  id: string;
  sessionNumber: number;
  weekNumber: number;
  date: Date;
  startTime: string;
  endTime: string;
  format: Format;
  location: string;
  sessionType: 'intro' | 'lecture' | 'lab-heavy' | 'exam' | 'capstone';
  chapters: number[];
  chapterTitles: string[];
  topics: string[];
  lab: string;
  prerequisites: string;
  notes: string;
  isFinals: boolean;
}

// ── CYBR 4310 data ─────────────────────────────────────────────────────────
// Chapters from: CompTIA PenTest+ (PT0-003) textbook
const CYBR_CHAPTERS = [
  'Introduction to Penetration Testing',            // Ch.1  — used in Session 1 (intro)
  'Setting Up a Penetration-Testing Lab',           // Ch.2  — Session 3
  'Engagement Management',                          // Ch.3  — Session 4
  'Reporting and Communication',                    // Ch.4  — Session 5
  'Reconnaissance and Enumeration',                 // Ch.5  — Session 6
  'Performing Vulnerability Scanning',              // Ch.6  — Session 7
  'Exploitation Methods and Tools',                 // Ch.7  — Session 8
  'Network Attacks and Attack Vectors',             // Ch.8  — Session 9
  'Wireless and Specialized Systems Attack Vectors and Attacks', // Ch.9 — Session 10
  'Application-Based Attack Vectors and Attacks',   // Ch.10 — Session 11
  'Host Attack Vectors and Cloud Technologies Attacks', // Ch.11 — Session 12
  'Social Engineering and Physical Attacks',        // Ch.12 — Session 13
  'Writing and Understanding Code',                 // Ch.13 — Session 14
  'The Final Penetration-Testing Project',          // Ch.14 — Session 15
];
const CYBR_TOPICS: string[][] = [
  // [0] Session 1 — Course Introduction (partial; rest hardcoded in generator)
  ['Course overview & syllabus walkthrough','Kali Linux installation & VM setup','Lab environment verification','Introduction to the pentesting mindset'],
  // [1] Ch.1 — Introduction to Penetration Testing (merged into Session 1)
  ['What is penetration testing?','Types of pentesters (white/gray/black box)','Pentest methodology overview (PTES, OWASP)','Legal & ethical foundations','Certifications overview (PenTest+, CEH, OSCP)'],
  // [2] Ch.2 — Setting Up a Penetration-Testing Lab (Session 3)
  ['Virtualization platforms: VirtualBox & VMware','Kali Linux configuration & updates','Target VMs: Metasploitable, DVWA, VulnHub','Network isolation & lab architecture','Essential tools setup & verification'],
  // [3] Ch.3 — Engagement Management (Session 4)
  ['Scope definition & Statement of Work','Rules of Engagement (RoE) document','Communication protocols with client','Permission & authorization requirements','Legal documentation & contracts'],
  // [4] Ch.4 — Reporting and Communication (Session 5)
  ['Pentest report structure','Executive vs technical summary','Findings documentation & CVSS severity ratings','Remediation recommendations','Presenting findings professionally'],
  // [5] Ch.5 — Reconnaissance and Enumeration (Session 6)
  ['OSINT techniques & passive footprinting','Maltego & Recon-ng walkthrough','Active scanning with Nmap','Service enumeration & banner grabbing','DNS, WHOIS & social media intel gathering'],
  // [6] Ch.6 — Performing Vulnerability Scanning (Session 7)
  ['Vulnerability scanner workflow','Nessus & OpenVAS configuration','CVE & CVSS scoring','Interpreting scan results','Distinguishing vulnerabilities from false positives'],
  // [7] Ch.7 — Exploitation Methods and Tools (Session 8)
  ['Metasploit Framework overview','Selecting & configuring exploits','Payload types: bind, reverse, Meterpreter','Manual exploitation techniques','Basic post-exploitation & session handling'],
  // [8] Ch.8 — Network Attacks and Attack Vectors (Session 9)
  ['Man-in-the-middle attacks','ARP poisoning & DNS spoofing','Packet sniffing with Wireshark','Pass-the-hash & credential relay attacks','Network protocol weaknesses & defenses'],
  // [9] Ch.9 — Wireless and Specialized Systems (Session 10)
  ['WPA2 cracking methodology','Evil twin & deauth attacks','Wireless scanning tools (Aircrack-ng)','IoT & OT security attack vectors','SCADA & embedded device vulnerabilities'],
  // [10] Ch.10 — Application-Based Attack Vectors (Session 11)
  ['OWASP Top 10 walkthrough','SQL injection & XSS hands-on','Burp Suite for web app testing','Authentication bypass techniques','API vulnerability testing & enumeration'],
  // [11] Ch.11 — Host Attack Vectors and Cloud Technologies (Session 12)
  ['Privilege escalation: Windows & Linux','Lateral movement techniques','Cloud misconfigurations (AWS/Azure)','Container security & Docker attack vectors','Persistence mechanisms & living off the land (LOL)'],
  // [12] Ch.12 — Social Engineering and Physical Attacks (Session 13)
  ['Phishing campaign design & execution','Pretexting & vishing techniques','Physical penetration concepts','Badge cloning & tailgating tactics','USB drop attacks & organizational defense'],
  // [13] Ch.13 — Writing and Understanding Code (Session 14)
  ['Bash & Python scripting for pentesters','Reading & understanding exploit code','Custom payload development basics','Automating reconnaissance tasks','Code review for common vulnerabilities'],
  // [14] Ch.14 — The Final Penetration-Testing Project (Session 15)
  ['Full-scope engagement simulation planning','Enumeration → exploitation → post-exploitation flow','Team collaboration on assessments','Preparing the final report','Lessons learned & remediation walkthrough'],
  // [15] Capstone presentations
  [],
];
const CYBR_LABS = [
  'No lab — Environment setup & Ch.1 intro session',
  'No lab — Networking 101 Review session',
  'Lab 2 — Kali Linux full setup & tool verification',
  'Lab 3 — Scope document & Rules of Engagement drafting',
  'Lab 4 — Draft pentest report section exercise',
  'Lab 5 — Passive OSINT with Maltego & active scan with Nmap',
  'Lab 6 — Vulnerability scanning with Nessus/OpenVAS',
  'Lab 7 — Exploitation with Metasploit on Metasploitable',
  'Lab 8 — Network sniffing & ARP poisoning with Wireshark',
  'Lab 9 — Wireless capture & WPA2 cracking with Aircrack-ng',
  'Lab 10 — Web app testing with Burp Suite (DVWA)',
  'Lab 11 — Cloud misconfiguration hunting (AWS/Azure sandbox)',
  'Lab 12 — Social engineering simulation & phishing email analysis',
  'Lab 13 — Custom Python recon & exploit automation script',
  'Lab 14 — Full engagement: enum → exploit → report draft',
  'No lab — Capstone presentations',
];
const CYBR_PREREQS = [
  'Install VirtualBox/VMware + download Kali ISO before class',
  'Review Chapter 1 notes; bring questions',
  'Read Chapter 2; VirtualBox + Kali ISO downloaded before class',
  'Read Chapter 3; prepare a mock scope & RoE template',
  'Read Chapter 4; review CVSS scoring basics',
  'Read Chapter 5; Maltego Community Edition installed',
  'Read Chapter 6; Nessus trial activated or OpenVAS installed',
  'Read Chapter 7; Metasploit installed & Metasploitable VM ready',
  'Read Chapter 8; Wireshark installed & tested',
  'Read Chapter 9; wireless adapter available; Aircrack-ng installed',
  'Read Chapter 10; Burp Suite Community installed; DVWA VM ready',
  'Read Chapter 11; AWS Free Tier or Azure trial account ready',
  'Read Chapter 12; review social engineering case studies',
  'Read Chapter 13; Python 3 installed & basics reviewed',
  'Read Chapter 14; all previous labs completed; final report outline ready',
  'Submit final capstone report before class',
];

// ── ITSY 2301 data ─────────────────────────────────────────────────────────
// Chapters from: Networking Security, Firewalls, and VPNs 4th Ed. (Jones & Bartlett)
const ITSY_CHAPTERS = [
  'Cybersecurity Primer',
  'Common Network Topologies and Infrastructure',
  'Planning Network Security',
  'Firewall Fundamentals',
  'Firewall Implementation',
  'Firewall Configuration',
  'Advanced Threats and Intrusion Detection',
  'Advanced Network Monitoring, Incident Response, and Forensics',
  'VPN Fundamentals',
  'VPN Deployment Considerations and Enhancements',
  'VPN Configuration and Management',
  'Assessing Network Security Risks and Guidelines',
  'Troubleshooting the Entire Network',
  'Training Staff, Regulatory Considerations, and Compliance',
];
const ITSY_TOPICS: string[][] = [
  // [0] Session 1 — Course Introduction
  ['Course overview & syllabus','Hybrid schedule walkthrough (in-person vs virtual weeks)','Lab tool setup (GNS3 / Packet Tracer)','Textbook access & expectations'],
  // [1] Ch.1 — Cybersecurity Primer
  ['CIA triad (Confidentiality, Integrity, Availability)','Types of threats & threat actors','Common attack methods & vectors','Security frameworks overview (NIST, ISO 27001)','Risk management fundamentals'],
  // [2] Ch.2 — Common Network Topologies and Infrastructure
  ['LAN, WAN, MAN, and cloud topologies','Network devices: routers, switches, firewalls','OSI model & TCP/IP stack review','Key protocols: DNS, DHCP, HTTP, SSH, SNMP','Network infrastructure design principles'],
  // [3] Ch.3 — Planning Network Security
  ['Security policy development process','Threat modeling & risk assessment','Defense-in-depth strategies','Network security architecture planning','Business continuity & disaster recovery basics'],
  // [4] Ch.4 — Firewall Fundamentals
  ['Firewall types: packet filtering, stateful, proxy, NGFW','How firewalls process traffic','DMZ architecture & placement strategies','Inbound vs outbound traffic control','Firewall rule logic & default-deny principle'],
  // [5] Ch.5 — Firewall Implementation
  ['Firewall deployment planning & placement','Hardware vs software firewalls','Dual-firewall & screened subnet topology','Bastion host configuration','Testing & validating firewall rules'],
  // [6] Ch.6 — Firewall Configuration
  ['ACL design & rule ordering','NAT & PAT configuration','Logging, alerting & audit trails','High availability & failover configuration','Firewall hardening checklist'],
  // [7] Ch.7 — Advanced Threats and Intrusion Detection
  ['Advanced Persistent Threats (APTs)','Zero-day exploits & defense strategies','IDS vs IPS: detection approaches','Signature vs anomaly-based detection','Snort IDS rule creation & tuning'],
  // [8] Ch.8 — Advanced Network Monitoring, Incident Response, and Forensics
  ['Network traffic analysis with Wireshark','SIEM architecture & use cases','Incident response lifecycle (Prep → Recovery)','Digital forensics fundamentals','Evidence handling & chain of custody'],
  // [9] Ch.9 — VPN Fundamentals
  ['VPN concepts & use cases','Tunneling protocols: IPSec, SSL/TLS, WireGuard','Site-to-site vs remote access VPN','VPN encryption & authentication','VPN security risks & best practices'],
  // [10] Ch.10 — VPN Deployment Considerations and Enhancements
  ['VPN gateway selection & placement','PKI & digital certificates for VPN auth','Split tunneling risks & policy','VPN scalability & high availability','Enterprise VPN deployment scenarios'],
  // [11] Ch.11 — VPN Configuration and Management
  ['OpenVPN & IPSec hands-on configuration','VPN client provisioning & setup','Monitoring VPN connections & logs','Troubleshooting VPN connectivity issues','VPN policy management & auditing'],
  // [12] Ch.12 — Assessing Network Security Risks and Guidelines
  ['Risk assessment methodologies','Vulnerability scanning & assessment tools','Penetration testing fundamentals','Compliance frameworks: PCI-DSS, HIPAA, NIST','Security audit procedures & documentation'],
  // [13] Ch.13 — Troubleshooting the Entire Network
  ['Systematic troubleshooting methodology','Common firewall & VPN failure scenarios','Protocol analyzers & network diagnostic tools','Resolving connectivity & performance problems','Escalation procedures & documentation'],
  // [14] Ch.14 — Training Staff, Regulatory Considerations, and Compliance
  ['Security awareness training programs','Social engineering prevention','Regulatory requirements: HIPAA, PCI-DSS, GDPR','Compliance documentation & reporting','Building a security-aware organizational culture'],
  // [15] Finals
  [],
];
const ITSY_LABS = [
  'No lab — Environment setup session',
  'Lab 1 — Cybersecurity threat mapping & CIA triad exercise',
  'Lab 2 — Network topology diagramming in draw.io/Packet Tracer',
  'Lab 3 — Security policy gap analysis workshop',
  'Lab 4 — Firewall traffic flow & rule logic analysis',
  'Lab 5 — Packet Tracer: dual-firewall DMZ implementation',
  'Lab 6 — ACL configuration & NAT lab in GNS3',
  'Lab 7 — Snort IDS rule creation & alert tuning',
  'Lab 8 — Wireshark traffic capture & IR tabletop scenario',
  'Lab 9 — OpenVPN remote access setup',
  'Lab 10 — Site-to-site IPSec VPN configuration',
  'Lab 11 — VPN troubleshooting & log analysis',
  'Lab 12 — Vulnerability assessment with Nessus/OpenVAS',
  'Lab 13 — Full network troubleshooting challenge',
  'Lab 14 — Compliance checklist & security policy audit',
  'No lab — Final exam & project presentations',
];
const ITSY_PREREQS = [
  'Install GNS3 or Packet Tracer before first class; bring laptop',
  'Read Chapter 1; review CIA triad & common attack types',
  'Read Chapter 2; review OSI model & TCP/IP layers',
  'Read Chapter 3; draft a basic security policy outline',
  'Read Chapter 4; review firewall types & DMZ concepts',
  'Read Chapter 5; Packet Tracer lab file downloaded',
  'Read Chapter 6; GNS3 topology file ready',
  'Read Chapter 7; Snort installed locally',
  'Read Chapter 8; Wireshark installed; review IR lifecycle',
  'Read Chapter 9; review IPSec & SSL/TLS fundamentals',
  'Read Chapter 10; PKI & certificate concepts reviewed',
  'Read Chapter 11; OpenVPN client installed',
  'Read Chapter 12; Nessus trial or OpenVAS installed',
  'Read Chapter 13; review all prior lab configurations',
  'Read Chapter 14; compliance framework overview completed',
  'Submit final project before class; review all notes',
];

// ── Session generators ─────────────────────────────────────────────────────
function generateCYBR(): Session[] {
  const sessions: Session[] = [];

  // Session 1 — Week 1 — Course Introduction & Chapter 1 combined
  sessions.push({
    id: 'cy-1', sessionNumber: 1, weekNumber: 1,
    date: new Date(2026,7,29), startTime: '1:00 PM', endTime: '5:50 PM',
    format: 'in-person', location: 'Collin College — Room TBD',
    sessionType: 'intro',
    chapters: [1], chapterTitles: ['Course Introduction & Lab Setup · Introduction to Penetration Testing'],
    topics: [
      'Course overview & syllabus walkthrough',
      'Kali Linux installation & VM setup',
      'Lab environment verification',
      'What is penetration testing?',
      'Types of pentesters (white/gray/black box)',
      'Pentest methodology overview (PTES, OWASP)',
      'Legal & ethical foundations',
      'Certifications overview (PenTest+, CEH, OSCP)',
    ],
    lab: CYBR_LABS[0],
    prerequisites: CYBR_PREREQS[0],
    notes: '🎉 First class — bring your laptop! Ch.1 covered this session.',
    isFinals: false,
  });

  // Session 2 — Week 2 — Networking 101 Review (no chapter)
  sessions.push({
    id: 'cy-2', sessionNumber: 2, weekNumber: 2,
    date: new Date(2026,7,29 + 7), startTime: '1:00 PM', endTime: '5:50 PM',
    format: 'in-person', location: 'Collin College — Room TBD',
    sessionType: 'lecture',
    chapters: [], chapterTitles: ['Networking 101 Review'],
    topics: [
      'OSI model refresher',
      'TCP/IP fundamentals',
      'Subnetting & CIDR notation',
      'Common protocols (DNS, DHCP, HTTP, SSH)',
      'Network topology & routing basics',
      'Wireshark quick intro — reading packet captures',
    ],
    lab: 'No lab — Review & Q&A session',
    prerequisites: 'Review Chapter 1 notes from last week',
    notes: '📖 Foundational review before active content begins',
    isFinals: false,
  });

  // Sessions 3–15 — Week 3–15 — Ch.2 through Ch.14
  for (let i = 0; i < 13; i++) {
    const date = new Date(2026,7,29); date.setDate(date.getDate() + (i+2)*7);
    sessions.push({
      id: `cy-${i+3}`, sessionNumber: i+3, weekNumber: i+3,
      date, startTime: '1:00 PM', endTime: '5:50 PM',
      format: 'in-person', location: 'Collin College — Room TBD',
      sessionType: i === 12 ? 'lab-heavy' : 'lecture',
      chapters: [i+2], chapterTitles: [CYBR_CHAPTERS[i+1]],
      topics: CYBR_TOPICS[i+2] || [],
      lab: CYBR_LABS[i+2] || '',
      prerequisites: CYBR_PREREQS[i+2] || '',
      notes: '',
      isFinals: false,
    });
  }

  // Session 16 — Week 16 — Capstone
  sessions.push({
    id: 'cy-16', sessionNumber: 16, weekNumber: 16,
    date: new Date(2026,11,12), startTime: '1:00 PM', endTime: '5:50 PM',
    format: 'in-person', location: 'Collin College — Room TBD',
    sessionType: 'capstone',
    chapters: [15], chapterTitles: ['Capstone Project — Final Presentations'],
    topics: ['Final project presentations','Peer review & feedback','Course wrap-up & Q&A','Certification guidance'],
    lab: CYBR_LABS[15], prerequisites: CYBR_PREREQS[15],
    notes: '🎓 Finals — submit report before class', isFinals: true,
  });

  return sessions;
}

function generateITSY(): Session[] {
  const weekFormats: Format[] = ['in-person','in-person','virtual','in-person','virtual','in-person','virtual','in-person'];
  const sessions: Session[] = [];
  let sesNum = 0;

  for (let week = 0; week < 8; week++) {
    const fmt = weekFormats[week];
    const loc = fmt === 'virtual' ? 'Microsoft Teams (link in email)' : 'Collin College — Room TBD';
    const tue = new Date(2026,7,25); tue.setDate(tue.getDate() + week*7);
    const thu = new Date(tue); thu.setDate(tue.getDate() + 2);

    [tue, thu].forEach((date, dayIdx) => {
      sesNum++;
      const isFinals = week === 7 && dayIdx === 1;
      const baseNote = isFinals ? '🎓 Finals week' : fmt === 'virtual' ? '💻 Virtual class — join via Teams' : '';

      // ── Session 1: Week 1 Tue — Course Introduction & Setup (unchanged) ──
      if (sesNum === 1) {
        sessions.push({
          id: 'ns-1', sessionNumber: 1, weekNumber: 1, date, startTime: '6:00 PM', endTime: '8:50 PM',
          format: fmt, location: loc, sessionType: 'intro',
          chapters: [], chapterTitles: ['Course Introduction & Setup'],
          topics: ITSY_TOPICS[0],
          lab: ITSY_LABS[0],
          prerequisites: ITSY_PREREQS[0],
          notes: '🎉 First class — check hybrid schedule!',
          isFinals: false,
        });

      // ── Session 2: Week 1 Thu — Networking 101 Review ──
      } else if (sesNum === 2) {
        sessions.push({
          id: 'ns-2', sessionNumber: 2, weekNumber: 1, date, startTime: '6:00 PM', endTime: '8:50 PM',
          format: fmt, location: loc, sessionType: 'lecture',
          chapters: [], chapterTitles: ['Networking 101 Review'],
          topics: [
            'OSI model refresher',
            'TCP/IP fundamentals',
            'Subnetting & CIDR notation',
            'Common protocols (DNS, DHCP, HTTP)',
            'Network topology & routing basics',
            'Intro to firewall concepts',
          ],
          lab: 'No lab — Review & Q&A session',
          prerequisites: 'Review course syllabus from Tuesday',
          notes: '📖 Foundational networking review before firewall content',
          isFinals: false,
        });

      // ── Session 3: Week 2 Tue — Ch.1 + Ch.2 combined ──
      } else if (sesNum === 3) {
        sessions.push({
          id: 'ns-3', sessionNumber: 3, weekNumber: 2, date, startTime: '6:00 PM', endTime: '8:50 PM',
          format: fmt, location: loc, sessionType: 'lecture',
          chapters: [1, 2], chapterTitles: [`${ITSY_CHAPTERS[0]} + ${ITSY_CHAPTERS[1]}`],
          topics: [
            // Ch.1 — Cybersecurity Primer
            'CIA triad (Confidentiality, Integrity, Availability)',
            'Types of threats & threat actors',
            'Common attack methods & vectors',
            // Ch.2 — Common Network Topologies and Infrastructure
            'LAN, WAN, MAN, and cloud topologies',
            'Network devices: routers, switches, firewalls',
            'OSI model & TCP/IP stack review',
          ],
          lab: ITSY_LABS[1],
          prerequisites: ITSY_PREREQS[1],
          notes: '📚 Ch.1 + Ch.2 covered in one session',
          isFinals: false,
        });

      // ── Sessions 4–16: Ch.3 onwards — same formula shifted by 1 ──
      } else {
        // sesNum 4 → topicIdx 3 (Ch.3), sesNum 5 → topicIdx 4 (Ch.4), …
        const topicIdx = sesNum - 1;   // 0-based index into ITSY_TOPICS
        const chNum = sesNum - 1;      // Ch.3 for sesNum=4, Ch.4 for sesNum=5, …
        sessions.push({
          id: `ns-${sesNum}`, sessionNumber: sesNum, weekNumber: week + 1,
          date, startTime: '6:00 PM', endTime: '8:50 PM',
          format: fmt, location: loc,
          sessionType: isFinals ? 'exam' : 'lecture',
          chapters: isFinals ? [] : [chNum],
          chapterTitles: isFinals ? ['Final Exam & Project Presentations'] : [ITSY_CHAPTERS[chNum - 1]],
          topics: ITSY_TOPICS[topicIdx] || [],
          lab: ITSY_LABS[topicIdx] || '',
          prerequisites: ITSY_PREREQS[topicIdx] || '',
          notes: baseNote,
          isFinals,
        });
      }
    });
  }
  return sessions;
}


// ── ITSY 1300 (OSINT) data ─────────────────────────────────────────────────
// Imported from the ITSY 1300 course calendar spreadsheet (Tue/Thu, 6:00–9:50 PM, IT306).
// Textbook: OSINT Techniques, 11th Ed. TBA dates will be confirmed in Canvas.
const OSINT_SESSIONS_RAW: { n: number; w: number; y: number; m: number; d: number; holiday: boolean; ch: string; title: string; topics: string[]; reading: string; lab: string; notes: string }[] = [
 {
  "n": 1,
  "w": 1,
  "y": 2026,
  "m": 9,
  "d": 20,
  "holiday": false,
  "ch": "Ch. 47, 45",
  "title": "Foundations and ethics",
  "topics": [
   "Course introduction",
   "ethical OSINT and threat intelligence",
   "OSI, IPv4, TCP/UDP and ports",
   "Windows/Linux commands",
   "SSH and RDP"
  ],
  "reading": "Reading: Ch. 47 p. 582 policy introduction and pp. 584–585 Ethics. Networking refresher handout.",
  "lab": "",
  "notes": "📌 Due: Introduction and ethics paper: TBA."
 },
 {
  "n": 2,
  "w": 1,
  "y": 2026,
  "m": 9,
  "d": 22,
  "holiday": false,
  "ch": "Ch. 45, 1",
  "title": "Collection planning",
  "topics": [
   "Collection planning, OSINT frameworks, open/subscription sources, research environments, operations management, classification and evidence handling"
  ],
  "reading": "Reading: Ch. 45 pp. 561–564; Ch. 1 pp. 9–10.",
  "lab": "",
  "notes": "📌 Due: Discussion 1: initial Oct 22; replies Oct 25, 11:59 PM. · 📝 In-class quiz dates: TBA"
 },
 {
  "n": 3,
  "w": 2,
  "y": 2026,
  "m": 9,
  "d": 27,
  "holiday": false,
  "ch": "Ch. 32–33",
  "title": "Internet architecture",
  "topics": [
   "Domains, registration, DNS, IPs, hosting and infrastructure",
   "organizational assets and attribution limitations"
  ],
  "reading": "Reading: Ch. 32 pp. 396–399; Ch. 33 pp. 416–417; ICANN RDAP supplement.",
  "lab": "",
  "notes": "📝 In-class quiz dates: TBA"
 },
 {
  "n": 4,
  "w": 2,
  "y": 2026,
  "m": 9,
  "d": 29,
  "holiday": false,
  "ch": "Ch. 17",
  "title": "Search engines",
  "topics": [
   "Search engines, advanced queries, query refinement, collection logs and open/subscription information sources"
  ],
  "reading": "Reading: Ch. 17 pp. 186–189, p. 191 Search Tools.",
  "lab": "Search and Infrastructure Evidence — Graded in class; due 9:50 PM.",
  "notes": "📌 Due: Discussions 2A/2B: initial Oct 29; replies Nov 1, 11:59 PM. Domain analysis: TBA."
 },
 {
  "n": 5,
  "w": 3,
  "y": 2026,
  "m": 10,
  "d": 3,
  "holiday": false,
  "ch": "Ch. 46",
  "title": "Source validation",
  "topics": [
   "Source credibility, corroboration, misinformation, bias, alternative explanations and analytic confidence"
  ],
  "reading": "Reading: Ch. 46 p. 575, pp. 579–580 sourcing and source quality.",
  "lab": "",
  "notes": "📝 In-class quiz dates: TBA"
 },
 {
  "n": 6,
  "w": 3,
  "y": 2026,
  "m": 10,
  "d": 5,
  "holiday": false,
  "ch": "Ch. 27–30",
  "title": "Media and geographic analysis",
  "topics": [
   "Image, video and document verification",
   "metadata interpretation, geographic clues and verification limitations"
  ],
  "reading": "Reading: Ch. 27 pp. 329–330; Ch. 28 p. 350; Ch. 29 pp. 355–357, 364, 367; Ch. 30 p. 372 introduction and p. 375 reverse image search.",
  "lab": "Media Verification and Misinformation — Graded in class; due 9:50 PM.",
  "notes": "📌 Due: Discussion 3: initial Nov 5; replies Nov 8, 11:59 PM. Source evaluation: TBA."
 },
 {
  "n": 7,
  "w": 4,
  "y": 2026,
  "m": 10,
  "d": 10,
  "holiday": false,
  "ch": "Ch. 34, 46",
  "title": "Public records and links",
  "topics": [
   "Public and corporate records, organizational relationships, link diagrams, association matrices and uncertain links"
  ],
  "reading": "Reading: Ch. 34 pp. 424–427; Ch. 46 pp. 575–578; association matrix handout.",
  "lab": "",
  "notes": "📝 In-class quiz dates: TBA"
 },
 {
  "n": 8,
  "w": 4,
  "y": 2026,
  "m": 10,
  "d": 12,
  "holiday": false,
  "ch": "Ch. 22–24 (selected)",
  "title": "Social media and identities",
  "topics": [
   "Social media intelligence, digital identities, footprints, cross-platform correlation and relationship uncertainty"
  ],
  "reading": "Reading: Ch. 22 pp. 259–261; Ch. 23 p. 292; Ch. 24 pp. 303–304.",
  "lab": "Identities, Public Records and Link Analysis — Graded in class; due 9:50 PM.",
  "notes": "📌 Due: Discussion 4: initial Nov 12; replies Nov 15, 11:59 PM. Profile/social analyses: TBA."
 },
 {
  "n": 9,
  "w": 5,
  "y": 2026,
  "m": 10,
  "d": 17,
  "holiday": false,
  "ch": "Ch. 47; Tor handout",
  "title": "Privacy and Deep Web/Tor research",
  "topics": [
   "Privacy and collection boundaries",
   "surface web, non-indexed databases and onion services",
   "approved Tor lab research, source verification and anonymity limitations"
  ],
  "reading": "Reading: Ch. 47 p. 582 policy introduction, pp. 584–585 Ethics; Deep Web/Tor handout; Tor Project Onion Services and Best Practices.",
  "lab": "Deep Web and Tor Research: Access, Verification and Ethics — Graded in class; due 9:50 PM.",
  "notes": "📝 In-class quiz dates: TBA"
 },
 {
  "n": 10,
  "w": 5,
  "y": 2026,
  "m": 10,
  "d": 19,
  "holiday": false,
  "ch": "Ch. 45; TTP supplement",
  "title": "TTP-based threat assessment",
  "topics": [
   "Threat TTPs, exposed assets, control gaps and vulnerability assessment",
   "supported inferences and mitigation recommendations"
  ],
  "reading": "Reading: Ch. 45 pp. 561–562; MITRE ATT&CK definitions and instructor TTP assessment supplement.",
  "lab": "",
  "notes": "📌 Due: Discussion 5: initial Nov 19; replies Nov 22, 11:59 PM. Ethics/footprint papers: TBA."
 },
 {
  "n": 11,
  "w": 6,
  "y": 2026,
  "m": 10,
  "d": 24,
  "holiday": false,
  "ch": "Ch. 34; BIA supplement",
  "title": "Business impact analysis",
  "topics": [
   "Business impact analysis: critical services, dependencies, disruption impacts over time and recovery priorities"
  ],
  "reading": "Reading: Ch. 34 pp. 426–427; NIST SP 800-34 Rev. 1 section 3.2 (printed pp. 15–19). Recommended: Appendix B.",
  "lab": "",
  "notes": "📌 Due: Discussion 6: holiday-week deadlines TBA. · 📝 In-class quiz dates: TBA"
 },
 {
  "n": 12,
  "w": 6,
  "y": 2026,
  "m": 10,
  "d": 26,
  "holiday": true,
  "ch": "",
  "title": "Holiday — no class",
  "topics": [
   "No lecture or class meeting"
  ],
  "reading": "",
  "lab": "",
  "notes": ""
 },
 {
  "n": 13,
  "w": 7,
  "y": 2026,
  "m": 11,
  "d": 1,
  "holiday": false,
  "ch": "Ch. 36, 11–12; IR supplement",
  "title": "Breaches, response and collection automation",
  "topics": [
   "Breach/exposure intelligence, incident response, TTPs and business impact",
   "collection automation, scripting, metadata and output verification"
  ],
  "reading": "Reading: Ch. 36 pp. 438–439; Ch. 11 p. 136 introduction; Ch. 12 p. 148; NIST SP 800-61 Rev. 3 Executive Summary; scripting instructions.",
  "lab": "",
  "notes": "📝 In-class quiz dates: TBA"
 },
 {
  "n": 14,
  "w": 7,
  "y": 2026,
  "m": 11,
  "d": 3,
  "holiday": false,
  "ch": "Ch. 45–47; government supplement",
  "title": "Government, HUMINT and leadership reporting",
  "topics": [
   "Government OSINT and privacy",
   "OSINT/HUMINT distinctions",
   "crisis intelligence, classification and reporting",
   "integrated TTP/BIA assessment",
   "written reports and oral leadership briefings. All lecture topics complete"
  ],
  "reading": "Reading: Ch. 45 p. 571; Ch. 46 pp. 575–580 (omit installation); Ch. 47 p. 582 policy introduction; government OSINT/HUMINT handout; IC OSINT Strategy 2024–2026 focus areas.",
  "lab": "Crisis Intelligence and Leadership Briefing — Graded in class; due 9:50 PM.",
  "notes": "📌 Due: Discussion 7: initial Dec 3; replies Dec 6, 11:59 PM. Automation lab: TBA."
 },
 {
  "n": 15,
  "w": 8,
  "y": 2026,
  "m": 11,
  "d": 8,
  "holiday": false,
  "ch": "",
  "title": "Project delivery — first groups",
  "topics": [
   "First groups deliver final projects. No new lecture topics"
  ],
  "reading": "No new reading.",
  "lab": "",
  "notes": "📌 Due: Final written report: TBA. · 📝 Final project: first groups"
 },
 {
  "n": 16,
  "w": 8,
  "y": 2026,
  "m": 11,
  "d": 10,
  "holiday": false,
  "ch": "",
  "title": "Project delivery — second groups",
  "topics": [
   "Second groups deliver final projects. No new lecture topics. Course ends December 11"
  ],
  "reading": "No new reading.",
  "lab": "",
  "notes": "📌 Due: Final reflection: deadlines TBA, by Dec 11. · 📝 Final project: second groups"
 }
];


function generateOSINT(): Session[] {
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const lastN = Math.max(...OSINT_SESSIONS_RAW.map(r => r.n));
  return OSINT_SESSIONS_RAW
    .filter(r => !r.holiday) // Nov 26 — Thanksgiving, no class (noted on the prior session)
    .map(r => {
      const isFinals = r.n >= lastN - 1; // Dec 8 / Dec 10 — project deliveries
      const holidayNote = r.n === 11 ? '🦃 No class Thu Nov 26 (holiday)' : '';
      return {
        id: `os-${r.n}`, sessionNumber: r.n, weekNumber: r.w,
        date: new Date(r.y, r.m, r.d), startTime: '6:00 PM', endTime: '9:50 PM',
        format: 'in-person' as Format, location: 'Collin College — IT306',
        sessionType: (r.n === 1 ? 'intro' : isFinals ? 'capstone' : r.lab ? 'lab-heavy' : 'lecture') as Session['sessionType'],
        chapters: [],
        chapterTitles: [r.ch ? `${r.title} · ${r.ch}` : r.title],
        topics: r.topics.map(cap),
        lab: r.lab,
        prerequisites: r.reading,
        notes: [r.n === 1 ? '🎉 First class — attendance is mandatory' : '', holidayNote, r.notes].filter(Boolean).join(' · '),
        isFinals,
      };
    });
}

// ── Format config ──────────────────────────────────────────────────────────
const FMT: Record<Format, { label: string; bg: string; text: string; border: string; eventBg: string; eventText: string; icon: React.ReactNode }> = {
  'in-person': { label:'In-Person', bg:'bg-emerald-500/10', text:'text-emerald-300', border:'border-emerald-500/30', eventBg:'bg-emerald-600', eventText:'text-white', icon:<Users className="w-3 h-3"/> },
  'virtual':   { label:'Virtual',   bg:'bg-blue-500/10',    text:'text-blue-300',    border:'border-blue-500/30',    eventBg:'bg-blue-600',    eventText:'text-white', icon:<Wifi className="w-3 h-3"/> },
  'online':    { label:'Online',    bg:'bg-purple-500/10',  text:'text-purple-300',  border:'border-purple-500/30',  eventBg:'bg-purple-600',  eventText:'text-white', icon:<Wifi className="w-3 h-3"/> },
};

const SESSION_ICON: Record<Session['sessionType'], React.ReactNode> = {
  intro:       <Star className="w-3.5 h-3.5 text-yellow-400"/>,
  lecture:     <BookOpen className="w-3.5 h-3.5 text-blue-400"/>,
  'lab-heavy': <FlaskConical className="w-3.5 h-3.5 text-cyan-400"/>,
  exam:        <GraduationCap className="w-3.5 h-3.5 text-purple-400"/>,
  capstone:    <GraduationCap className="w-3.5 h-3.5 text-amber-400"/>,
};

// ── Course color config ────────────────────────────────────────────────────
// Each course has its own accent used for calendar event blocks.
// Keeps CYBR 4310 and ITSY 2301 visually distinct at a glance.
const COURSE_CLR = {
  'cy4310':   { eventBg: 'bg-sky-600',    dot: 'bg-sky-400',    label: 'CYBR 4310' },
  'itsy2301': { eventBg: 'bg-violet-600', dot: 'bg-violet-400', label: 'ITSY 2301' },
  'itsy1300': { eventBg: 'bg-teal-600',   dot: 'bg-teal-400',   label: 'ITSY 1300' },
} as const;

/** Derives the course key from a session ID ('cy-*' → cy4310, 'ns-*' → itsy2301) */
function sessionCourse(id: string): keyof typeof COURSE_CLR {
  if (id.startsWith('os')) return 'itsy1300';
  return id.startsWith('cy') ? 'cy4310' : 'itsy2301';
}

// ── Helpers ────────────────────────────────────────────────────────────────
function parseTimeMins(t: string): number {
  const [time, period] = t.split(' ');
  const [h, m] = time.split(':').map(Number);
  let hr = h;
  if (period === 'PM' && h !== 12) hr += 12;
  if (period === 'AM' && h === 12) hr = 0;
  return hr * 60 + m;
}
function fmtDate(d: Date) { return d.toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' }); }
function sameDay(a: Date, b: Date) { return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate(); }
function isUpcoming(d: Date) { const t=new Date(); t.setHours(0,0,0,0); const s=new Date(d); s.setHours(0,0,0,0); return s>=t; }
function isPast(d: Date) { return !isUpcoming(d); }
function getWeekStart(date: Date): Date { const d=new Date(date); d.setDate(d.getDate()-d.getDay()); d.setHours(0,0,0,0); return d; }
function addDays(d: Date, n: number): Date { const r=new Date(d); r.setDate(r.getDate()+n); return r; }
const DAYS_SHORT = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ── Week Calendar View ─────────────────────────────────────────────────────
const GRID_START_H = 7;   // 7 AM
const GRID_END_H   = 22;  // 10 PM
const TOTAL_HOURS  = GRID_END_H - GRID_START_H; // 15
const ROW_H        = 60;  // px per hour
const HOURS_RANGE  = Array.from({ length: TOTAL_HOURS }, (_, i) => i + GRID_START_H);
const TIME_COL_W   = 56;  // px

function formatHour(h: number): string {
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

interface WeekViewProps { sessions: Session[]; onSessionClick: (id: string) => void; courseKey: 'cy4310' | 'itsy2301' | 'itsy1300'; }

function WeekCalendarView({ sessions, onSessionClick, courseKey: _courseKey }: WeekViewProps) {
  const today = useMemo(() => { const d=new Date(); d.setHours(0,0,0,0); return d; }, []);
  const [weekStart, setWeekStart] = useState<Date>(() => {
    // Default to the week containing the first upcoming session, or today
    const next = sessions.find(s => isUpcoming(s.date));
    return getWeekStart(next?.date ?? today);
  });
  const [view, setView] = useState<CalView>('week');
  const gridRef = useRef<HTMLDivElement>(null);

  // Scroll to current time or first event on mount
  useEffect(() => {
    if (gridRef.current) {
      const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
      const scrollTop = Math.max(0, ((nowMins/60 - GRID_START_H) * ROW_H) - 100);
      gridRef.current.scrollTop = scrollTop;
    }
  }, []);

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  const weekLabel = useMemo(() => {
    const end = weekDays[6];
    if (weekStart.getMonth() === end.getMonth())
      return `${MONTHS[weekStart.getMonth()]} ${weekStart.getDate()}–${end.getDate()}, ${weekStart.getFullYear()}`;
    return `${MONTHS[weekStart.getMonth()].slice(0,3)} ${weekStart.getDate()} – ${MONTHS[end.getMonth()].slice(0,3)} ${end.getDate()}, ${weekStart.getFullYear()}`;
  }, [weekStart, weekDays]);

  // Current time position
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const nowTop = ((nowMins / 60 - GRID_START_H) * ROW_H);

  // Sessions for this week
  const weekSessions = useMemo(() =>
    sessions.filter(s => weekDays.some(d => sameDay(d, s.date))),
    [sessions, weekDays]
  );

  // Month view data
  const [monthDate, setMonthDate] = useState(() => new Date(weekStart.getFullYear(), weekStart.getMonth(), 1));
  const monthDays = useMemo(() => {
    const firstDay = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1).getDay();
    const daysInMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
    return { firstDay, daysInMonth };
  }, [monthDate]);

  const goToday = () => { setWeekStart(getWeekStart(today)); setMonthDate(new Date(today.getFullYear(), today.getMonth(), 1)); };

  // Capture as non-narrowed string for JSX comparisons
  const activeView: string = view;

  // ── Week View ──
  if (view === 'week') {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
        {/* Toolbar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700 bg-slate-800/80">
          <div className="flex items-center gap-2">
            <button onClick={goToday} className="px-3 py-1.5 text-xs font-semibold bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg border border-slate-600 transition-colors">
              Today
            </button>
            <button onClick={() => setWeekStart(d => addDays(d, -7))} className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors">
              <ChevronLeft className="w-4 h-4"/>
            </button>
            <button onClick={() => setWeekStart(d => addDays(d, 7))} className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors">
              <ChevronRight className="w-4 h-4"/>
            </button>
            <span className="text-sm font-semibold text-slate-100 ml-1">{weekLabel}</span>
          </div>
          <div className="flex items-center gap-1 bg-slate-900 rounded-lg p-1 border border-slate-700">
            <button onClick={() => setView('week')} className={cn('px-3 py-1 text-xs font-semibold rounded-md transition-colors', activeView==='week' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200')}>Week</button>
            <button onClick={() => setView('month')} className={cn('px-3 py-1 text-xs font-semibold rounded-md transition-colors', activeView==='month' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200')}>Month</button>
          </div>
        </div>

        {/* Day column headers */}
        <div className="flex border-b border-slate-700" style={{ paddingLeft: TIME_COL_W }}>
          {weekDays.map((day, i) => {
            const isToday = sameDay(day, today);
            const hasSessions = sessions.some(s => sameDay(s.date, day));
            return (
              <div key={i} className={cn('flex-1 py-2.5 text-center border-l border-slate-700/50 min-w-0', isToday && 'bg-blue-500/5')}>
                <p className={cn('text-xs font-medium', isToday ? 'text-blue-400' : 'text-slate-500')}>{DAYS_SHORT[i]}</p>
                <div className={cn(
                  'w-8 h-8 mx-auto mt-0.5 rounded-full flex items-center justify-center text-sm font-bold',
                  isToday ? 'bg-blue-600 text-white' : hasSessions ? 'text-slate-100' : 'text-slate-500',
                )}>
                  {day.getDate()}
                </div>
                {hasSessions && (
                  <div className="flex justify-center gap-0.5 mt-0.5">
                    {/* Show a dot per unique course present on that day */}
                    {Array.from(new Set(sessions.filter(s => sameDay(s.date, day)).map(s => sessionCourse(s.id)))).map(ck => (
                      <span key={ck} className={cn('w-1.5 h-1.5 rounded-full', COURSE_CLR[ck].dot)} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Time grid */}
        <div ref={gridRef} className="overflow-y-auto" style={{ maxHeight: 420 }}>
          <div className="relative flex" style={{ height: TOTAL_HOURS * ROW_H }}>
            {/* Time labels */}
            <div className="shrink-0 relative" style={{ width: TIME_COL_W }}>
              {HOURS_RANGE.map(h => (
                <div key={h} className="absolute right-3 text-xs text-slate-600 font-medium" style={{ top: (h - GRID_START_H) * ROW_H - 8 }}>
                  {formatHour(h)}
                </div>
              ))}
            </div>

            {/* Day columns */}
            {weekDays.map((day, colIdx) => {
              const isToday = sameDay(day, today);
              const daySessions = weekSessions.filter(s => sameDay(s.date, day));
              return (
                <div key={colIdx} className={cn('flex-1 relative border-l border-slate-700/40 min-w-0', isToday && 'bg-blue-500/3')}
                  style={{ minWidth: 0 }}>
                  {/* Hour lines */}
                  {HOURS_RANGE.map(h => (
                    <div key={h} className="absolute left-0 right-0 border-t border-slate-700/30"
                      style={{ top: (h - GRID_START_H) * ROW_H }} />
                  ))}

                  {/* Half-hour lines */}
                  {HOURS_RANGE.map(h => (
                    <div key={`${h}-half`} className="absolute left-0 right-0 border-t border-slate-700/15"
                      style={{ top: (h - GRID_START_H) * ROW_H + ROW_H/2 }} />
                  ))}

                  {/* Now line */}
                  {isToday && nowTop >= 0 && nowTop <= TOTAL_HOURS * ROW_H && (
                    <div className="absolute left-0 right-0 z-20 flex items-center" style={{ top: nowTop }}>
                      <div className="w-2 h-2 rounded-full bg-blue-500 -ml-1 shrink-0" />
                      <div className="flex-1 h-px bg-blue-500" />
                    </div>
                  )}

                  {/* Session event blocks */}
                  {daySessions.map(s => {
                    const startMins = parseTimeMins(s.startTime);
                    const endMins   = parseTimeMins(s.endTime);
                    const top    = (startMins / 60 - GRID_START_H) * ROW_H;
                    const height = ((endMins - startMins) / 60) * ROW_H;
                    const courseClr = COURSE_CLR[sessionCourse(s.id)];
                    const eventColor = s.sessionType === 'intro' ? `${courseClr.eventBg} ring-2 ring-yellow-400/40`
                                     : s.sessionType === 'capstone' ? `${courseClr.eventBg} ring-2 ring-amber-400/40`
                                     : s.sessionType === 'exam' ? `${courseClr.eventBg} ring-2 ring-red-400/40`
                                     : courseClr.eventBg;

                    return (
                      <button key={s.id}
                        onClick={() => onSessionClick(s.id)}
                        className={cn('absolute left-1 right-1 rounded-lg px-2 py-1.5 text-left overflow-hidden hover:brightness-110 transition-all cursor-pointer shadow-lg z-10', eventColor)}
                        style={{ top, height }}>
                        <p className="text-xs font-bold text-white leading-tight truncate">
                          {s.sessionType === 'intro' ? '⭐ Intro' : s.chapters.length ? `Ch. ${s.chapters[0]}` : ''} {s.chapterTitles[0]}
                        </p>
                        <p className="text-xs text-white/70 truncate mt-0.5">{s.startTime} – {s.endTime}</p>
                        {s.format === 'virtual' && <p className="text-xs text-white/60 truncate">💻 Virtual</p>}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ── Month View ──
  const { firstDay, daysInMonth } = monthDays;
  const monthLabel = `${MONTHS[monthDate.getMonth()]} ${monthDate.getFullYear()}`;
  const blanks = Array.from({ length: firstDay });
  const dayCells = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700">
        <div className="flex items-center gap-2">
          <button onClick={goToday} className="px-3 py-1.5 text-xs font-semibold bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-lg border border-slate-600 transition-colors">Today</button>
          <button onClick={() => setMonthDate(d => new Date(d.getFullYear(), d.getMonth()-1, 1))} className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors"><ChevronLeft className="w-4 h-4"/></button>
          <button onClick={() => setMonthDate(d => new Date(d.getFullYear(), d.getMonth()+1, 1))} className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-700 rounded-lg transition-colors"><ChevronRight className="w-4 h-4"/></button>
          <span className="text-sm font-semibold text-slate-100 ml-1">{monthLabel}</span>
        </div>
        <div className="flex items-center gap-1 bg-slate-900 rounded-lg p-1 border border-slate-700">
          <button onClick={() => setView('week')} className={cn('px-3 py-1 text-xs font-semibold rounded-md transition-colors', activeView==='week' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200')}>Week</button>
          <button onClick={() => setView('month')} className={cn('px-3 py-1 text-xs font-semibold rounded-md transition-colors', activeView==='month' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200')}>Month</button>
        </div>
      </div>

      {/* Day-of-week headers */}
      <div className="grid grid-cols-7 border-b border-slate-700">
        {DAYS_SHORT.map(d => (
          <div key={d} className="py-2 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider">{d}</div>
        ))}
      </div>

      {/* Month grid */}
      <div className="grid grid-cols-7">
        {blanks.map((_, i) => <div key={`b${i}`} className="h-20 border-b border-r border-slate-700/40 bg-slate-800/50" />)}
        {dayCells.map(day => {
          const cellDate = new Date(monthDate.getFullYear(), monthDate.getMonth(), day);
          const isToday = sameDay(cellDate, today);
          const daySessions = sessions.filter(s => sameDay(s.date, cellDate));
          return (
            <div key={day} className={cn('h-20 border-b border-r border-slate-700/40 p-1.5 min-w-0 relative', isToday && 'bg-blue-500/8')}>
              <span className={cn('inline-flex w-6 h-6 items-center justify-center rounded-full text-xs font-bold', isToday ? 'bg-blue-600 text-white' : 'text-slate-400')}>
                {day}
              </span>
              <div className="mt-0.5 space-y-0.5">
                {daySessions.slice(0,2).map(s => {
                  const c = COURSE_CLR[sessionCourse(s.id)].eventBg;
                  return (
                    <button key={s.id} onClick={() => onSessionClick(s.id)}
                      className={cn('w-full text-left text-xs text-white px-1 py-0.5 rounded truncate font-medium', c)}>
                      {s.chapterTitles[0]}
                    </button>
                  );
                })}
                {daySessions.length > 2 && <p className="text-xs text-slate-500 px-1">+{daySessions.length-2} more</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Session List Card ──────────────────────────────────────────────────────
interface CardProps { session: Session; isNext: boolean; isInstructor: boolean; onEdit: (s: Session)=>void; highlighted: boolean; }

function SessionCard({ session: s, isNext, isInstructor, onEdit, highlighted }: CardProps) {
  const [expanded, setExpanded] = useState(isNext || highlighted);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (highlighted && ref.current) { ref.current.scrollIntoView({ behavior:'smooth', block:'center' }); } }, [highlighted]);

  const fmt = FMT[s.format];
  const past = isPast(s.date);

  return (
    <div ref={ref} className={cn(
      'rounded-2xl border transition-all duration-300',
      highlighted && 'border-yellow-400/60 ring-2 ring-yellow-400/20 shadow-lg shadow-yellow-400/10',
      isNext && !highlighted && 'border-blue-500/60 ring-1 ring-blue-500/20 shadow-lg shadow-blue-500/10',
      !isNext && !highlighted && !past && 'border-slate-700 hover:border-slate-600',
      past && 'border-slate-700/50 opacity-50',
    )}>
      <button onClick={() => setExpanded(e => !e)} className="w-full text-left">
        <div className="flex items-stretch">
          <div className={cn('w-1 rounded-l-2xl shrink-0',
            s.sessionType==='intro' ? 'bg-yellow-400' :
            s.sessionType==='capstone' ? 'bg-amber-500' :
            s.sessionType==='exam' ? 'bg-purple-500' :
            s.format==='virtual' ? 'bg-blue-500' : 'bg-emerald-500',
          )}/>
          <div className="flex-1 flex items-center gap-4 px-4 py-3.5">
            <div className={cn('w-9 h-9 rounded-full flex items-center justify-center text-xs font-black shrink-0 border-2',
              isNext ? 'bg-blue-600 border-blue-400 text-white' : past ? 'bg-slate-800 border-slate-600 text-slate-500' : 'bg-slate-800 border-slate-600 text-slate-300',
            )}>{s.sessionNumber}</div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {SESSION_ICON[s.sessionType]}
                <p className={cn('text-sm font-semibold leading-snug break-words', past ? 'text-slate-400' : 'text-slate-100')}>{s.chapterTitles.join(' + ')}</p>
                {isNext && <span className="text-xs font-bold text-blue-300 bg-blue-500/20 border border-blue-500/30 px-1.5 py-0.5 rounded-full shrink-0">Next Class</span>}
                {s.isFinals && <span className="text-xs font-bold text-amber-300 bg-amber-500/20 border border-amber-500/30 px-1.5 py-0.5 rounded-full shrink-0">🎓 Finals</span>}
              </div>
              <div className="flex items-center gap-3 mt-1 flex-wrap">
                <span className="text-xs text-slate-400 flex items-center gap-1"><CalendarDays className="w-3 h-3"/>{fmtDate(s.date)}</span>
                <span className="text-xs text-slate-400 flex items-center gap-1"><Clock className="w-3 h-3"/>{s.startTime} – {s.endTime}</span>
                <span className={cn('text-xs font-medium flex items-center gap-1 px-2 py-0.5 rounded-full border', fmt.bg, fmt.text, fmt.border)}>{fmt.icon}{fmt.label}</span>
                {s.chapters.length > 0 && <span className="text-xs text-slate-500">Ch. {s.chapters[0]}</span>}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {isInstructor && <button onClick={e=>{e.stopPropagation();onEdit(s);}} className="p-1.5 rounded-lg text-slate-600 hover:text-blue-400 hover:bg-blue-500/10 transition-colors"><Pencil className="w-3.5 h-3.5"/></button>}
              <div className="text-slate-500">{expanded ? <ChevronUp className="w-4 h-4"/> : <ChevronDown className="w-4 h-4"/>}</div>
            </div>
          </div>
        </div>
      </button>
      {expanded && (
        <div className="border-t border-slate-700/50 px-5 pb-4 pt-3 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3">
          {s.topics.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Topics Covered</p>
              <ul className="space-y-1">{s.topics.map((t,i)=><li key={i} className="text-xs text-slate-300 flex items-start gap-2"><span className="text-blue-400 mt-0.5 shrink-0">›</span>{t}</li>)}</ul>
            </div>
          )}
          <div className="space-y-3">
            {s.lab && <div><p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Lab Activity</p><p className="text-xs text-slate-300 flex items-center gap-1.5"><FlaskConical className="w-3.5 h-3.5 text-cyan-400 shrink-0"/>{s.lab}</p></div>}
            {s.prerequisites && <div><p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Prerequisites</p><p className="text-xs text-slate-300 flex items-center gap-1.5"><BookOpen className="w-3.5 h-3.5 text-amber-400 shrink-0"/>{s.prerequisites}</p></div>}
            <div><p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Location</p><p className="text-xs text-slate-300 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0"/>{s.location}</p></div>
            {s.notes && <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">{s.notes}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Edit Modal ─────────────────────────────────────────────────────────────
function EditModal({ session: s, onSave, onCancel }: { session: Session; onSave: (p:Partial<Session>)=>void; onCancel:()=>void }) {
  const [chapterTitles, setChapterTitles] = useState(s.chapterTitles.join('\n'));
  const [topics, setTopics] = useState(s.topics.join('\n'));
  const [lab, setLab] = useState(s.lab);
  const [prerequisites, setPrerequisites] = useState(s.prerequisites);
  const [format, setFormat] = useState<Format>(s.format);
  const [notes, setNotes] = useState(s.notes);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onCancel}/>
      <div className="relative bg-slate-900 border border-blue-500/30 rounded-2xl p-5 w-full max-w-lg shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-slate-100">Edit Session #{s.sessionNumber}</p>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-200"><X className="w-5 h-5"/></button>
        </div>
        <div className="space-y-3">
          <div><label className="block text-xs font-medium text-slate-400 mb-1">Chapter / Title <span className="text-slate-600">(one per line)</span></label><textarea rows={2} value={chapterTitles} onChange={e=>setChapterTitles(e.target.value)} className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500 resize-none"/></div>
          <div><label className="block text-xs font-medium text-slate-400 mb-1">Topics <span className="text-slate-600">(one per line)</span></label><textarea rows={4} value={topics} onChange={e=>setTopics(e.target.value)} className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500 resize-none"/></div>
          <div><label className="block text-xs font-medium text-slate-400 mb-1">Lab</label><input type="text" value={lab} onChange={e=>setLab(e.target.value)} className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500"/></div>
          <div><label className="block text-xs font-medium text-slate-400 mb-1">Prerequisites</label><input type="text" value={prerequisites} onChange={e=>setPrerequisites(e.target.value)} className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500"/></div>
          <div><label className="block text-xs font-medium text-slate-400 mb-1">Format</label><select value={format} onChange={e=>setFormat(e.target.value as Format)} className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 text-sm focus:outline-none focus:border-blue-500"><option value="in-person">In-Person</option><option value="virtual">Virtual (Teams)</option><option value="online">Online (Async)</option></select></div>
          <div><label className="block text-xs font-medium text-slate-400 mb-1">Notes</label><input type="text" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Optional note" className="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500"/></div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onCancel} className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm">Cancel</button>
          <button onClick={()=>onSave({chapterTitles:chapterTitles.split('\n').filter(Boolean),topics:topics.split('\n').filter(Boolean),lab,prerequisites,format,notes})} className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"><Check className="w-4 h-4"/>Save</button>
        </div>
      </div>
    </div>
  );
}

// ── Copy helper ────────────────────────────────────────────────────────────
function buildCopyText(sessions: Session[], courseCode: string, courseTitle: string): string {
  const header = `${courseCode} — ${courseTitle}\nCourse Calendar\n${'─'.repeat(80)}\n\n`;
  const colHeaders = ['Session', 'Week', 'Date', 'Time', 'Format', 'Chapter', 'Topic', 'Topics Covered', 'Lab Activity', 'Prerequisites'].join('\t');
  const rows = sessions.map(s =>
    [
      `Session ${s.sessionNumber}`,
      `Week ${s.weekNumber}`,
      fmtDate(s.date),
      `${s.startTime}–${s.endTime}`,
      FMT[s.format].label,
      s.chapters.length ? `Ch. ${s.chapters[0]}` : 'Intro',
      s.chapterTitles.join(', '),
      s.topics.join('; '),
      s.lab || '—',
      s.prerequisites || '—',
    ].join('\t')
  ).join('\n');
  return header + colHeaders + '\n' + rows;
}

// ── Table View ──────────────────────────────────────────────────────────────
interface TableViewProps {
  sessions: Session[];
  courseCode: string;
  courseTitle: string;
}

function TableView({ sessions, courseCode, courseTitle }: TableViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const text = buildCopyText(sessions, courseCode, courseTitle);
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <p className="text-sm text-slate-400">
          Syllabus-style view — <span className="text-slate-500">copy and paste into any document</span>
        </p>
        <button
          onClick={handleCopy}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold border transition-all',
            copied
              ? 'bg-emerald-600 border-emerald-500 text-white'
              : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700 hover:border-slate-500',
          )}
        >
          {copied ? <CheckCheck className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Copied!' : 'Copy Table'}
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-700">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-800 border-b border-slate-700">
              <th className="text-left px-4 py-3 text-xs font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap w-36">When</th>
              <th className="text-left px-4 py-3 text-xs font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap w-44">Topic</th>
              <th className="text-left px-4 py-3 text-xs font-bold text-slate-400 uppercase tracking-wider">Topics Covered</th>
              <th className="text-left px-4 py-3 text-xs font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap w-44">Lab Activity</th>
              <th className="text-left px-4 py-3 text-xs font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap w-52">Prerequisites</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => {
              const fmt = FMT[s.format];
              const past = isPast(s.date);
              const isIntroSession = s.sessionType === 'intro';
              // Alternate background by WEEK so all sessions in the same week share a color
              const rowBg = s.weekNumber % 2 !== 0 ? 'bg-slate-800/50' : 'bg-blue-950/40';

              return (
                <tr
                  key={s.id}
                  className={cn(
                    'border-b border-slate-700/50 align-top transition-colors hover:brightness-110',
                    rowBg,
                    past && 'opacity-50',
                  )}
                >
                  {/* When — left accent stripe shows week band color */}
                  <td className={cn(
                    'px-4 py-3 border-l-2',
                    s.weekNumber % 2 !== 0 ? 'border-l-slate-500' : 'border-l-blue-500/60',
                  )}>
                    <p className={cn(
                      'text-xs font-bold leading-tight',
                      isIntroSession ? 'text-yellow-400' : s.sessionType === 'capstone' ? 'text-amber-400' : 'text-slate-200',
                    )}>
                      {isIntroSession ? '⭐ Intro' : `Session ${s.sessionNumber}`}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">Wk {s.weekNumber} · {fmtDate(s.date)}</p>
                    <p className="text-[11px] text-slate-500">{s.startTime}–{s.endTime}</p>
                    <span className={cn(
                      'mt-1.5 inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded border',
                      fmt.bg, fmt.text, fmt.border,
                    )}>
                      {fmt.icon}{fmt.label}
                    </span>
                  </td>

                  {/* Topic */}
                  <td className="px-4 py-3">
                    {s.chapters.length > 0 && (
                      <p className="text-[11px] font-semibold text-slate-500 mb-0.5">Ch. {s.chapters[0]}</p>
                    )}
                    <p className="text-xs font-semibold text-slate-100 leading-snug">{s.chapterTitles.join(' + ')}</p>
                    {s.notes && (
                      <p className="text-[11px] text-amber-400 mt-1">{s.notes}</p>
                    )}
                  </td>

                  {/* Topics Covered */}
                  <td className="px-4 py-3">
                    {s.topics.length > 0 ? (
                      <ul className="space-y-0.5">
                        {s.topics.map((t, ti) => (
                          <li key={ti} className="text-[11px] text-slate-300 flex items-start gap-1.5">
                            <span className="text-slate-600 mt-0.5 shrink-0">›</span>
                            <span>{t}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-[11px] text-slate-600">—</span>
                    )}
                  </td>

                  {/* Lab Activity */}
                  <td className="px-4 py-3">
                    {s.lab && s.lab !== 'No lab — Environment setup session' && s.lab !== 'No lab — Final exam & project presentations' && s.lab !== 'No lab — Capstone presentations' ? (
                      <p className="text-[11px] text-cyan-400 flex items-start gap-1">
                        <FlaskConical className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{s.lab}</span>
                      </p>
                    ) : (
                      <span className="text-[11px] text-slate-600">{s.lab?.includes('No lab') ? 'No lab' : '—'}</span>
                    )}
                  </td>

                  {/* Prerequisites */}
                  <td className="px-4 py-3">
                    {s.prerequisites ? (
                      <p className="text-[11px] text-slate-400 flex items-start gap-1">
                        <BookOpen className="w-3 h-3 shrink-0 mt-0.5 text-amber-500" />
                        <span>{s.prerequisites}</span>
                      </p>
                    ) : (
                      <span className="text-[11px] text-slate-600">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Copy hint */}
      <p className="text-xs text-slate-600 text-center">
        Tip: The copied text is tab-separated — it pastes directly into Word, Google Docs, or Excel as a formatted table.
      </p>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────
type CourseKey = 'cy4310' | 'itsy2301' | 'itsy1300';

export default function CalendarPage() {
  const { user, activeSection, instructorView } = useAuthStore();
  const isInstructor = user?.role === 'instructor';

  // ── Derive active course reactively (no local useState) ──────────────────
  // Students: always derived from activeSection (changes when they switch courses in sidebar)
  // Instructor: derived from instructorView store value (changed via InstructorCourseTabs in Layout)
  const activeCourse: CourseKey = (() => {
    if (isInstructor) {
      // Instructor: map sectionId → course key, default 'all' → show both (use cy4310 grid first)
      if (instructorView === 'sec-ns1-f26') return 'itsy2301';
      if (instructorView === 'sec-os1-f26') return 'itsy1300';
      return 'cy4310'; // 'all' or 'sec-cy1-f26'
    }
    if (activeSection?.sectionId === 'sec-os1-f26') return 'itsy1300';
    return activeSection?.courseCode === 'ITSY 2301' ? 'itsy2301' : 'cy4310';
  })();

  // Show both courses in the grid when instructor is in 'all' mode
  const showBothForInstructor = isInstructor && instructorView === 'all';

  const cybrBase = useMemo(() => generateCYBR(), []);
  const itysBase = useMemo(() => generateITSY(), []);
  const osintBase = useMemo(() => generateOSINT(), []);
  const [cybrEdits, setCybrEdits] = useState<Record<string, Partial<Session>>>({});
  const [itysEdits, setItysEdits] = useState<Record<string, Partial<Session>>>({});
  const [osintEdits, setOsintEdits] = useState<Record<string, Partial<Session>>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [calendarViewMode, setCalendarViewMode] = useState<'visual' | 'table'>('visual');

  const cybrSessions: Session[] = cybrBase.map(s => ({ ...s, ...(cybrEdits[s.id] ?? {}) }));
  const itsySessions: Session[] = itysBase.map(s => ({ ...s, ...(itysEdits[s.id] ?? {}) }));
  const osintSessions: Session[] = osintBase.map(s => ({ ...s, ...(osintEdits[s.id] ?? {}) }));

  // Sessions to show: instructor 'all' = both, otherwise selected course only
  const sessions: Session[] = showBothForInstructor
    ? [...cybrSessions, ...itsySessions, ...osintSessions].sort((a, b) => a.date.getTime() - b.date.getTime())
    : activeCourse === 'cy4310' ? cybrSessions : activeCourse === 'itsy1300' ? osintSessions : itsySessions;

  // Edits setter for the active course
  const setEdits = activeCourse === 'cy4310' ? setCybrEdits : activeCourse === 'itsy1300' ? setOsintEdits : setItysEdits;

  const nextSession = sessions.find(s => isUpcoming(s.date));
  const pastCount = sessions.filter(s => isPast(s.date)).length;
  const upcomingCount = sessions.filter(s => isUpcoming(s.date)).length;
  const inPersonCount = sessions.filter(s => s.format === 'in-person').length;
  const virtualCount = sessions.filter(s => s.format === 'virtual').length;
  const progressPct = Math.round((pastCount / sessions.length) * 100);

  const courseInfo = activeCourse === 'itsy1300'
    ? { code:'ITSY 1300', crn:'17563 · Sec 2003K', title:'OSINT and Introductory Security Analysis', fmt:'Face-to-Face', days:'Tuesdays & Thursdays', time:'6:00 PM – 9:50 PM', start:'Oct 20, 2026', end:'Dec 10, 2026', weeks:8, color:'text-teal-400', accentBg:'bg-teal-500/10', accentBorder:'border-teal-500/20' }
    : activeCourse === 'cy4310'
    ? { code:'CYBR 4310', crn:'16827', title:'Penetration Testing', fmt:'Face-to-Face', days:'Saturdays', time:'1:00 PM – 5:50 PM', start:'Aug 29, 2026', end:'Dec 12, 2026', weeks:16, color:'text-blue-400', accentBg:'bg-blue-500/10', accentBorder:'border-blue-500/20' }
    : { code:'ITSY 2301', crn:'16826', title:'Firewalls and Network Security', fmt:'Hybrid', days:'Tuesdays & Thursdays', time:'6:00 PM – 8:50 PM', start:'Aug 25, 2026', end:'Oct 15, 2026', weeks:8, color:'text-cyan-400', accentBg:'bg-cyan-500/10', accentBorder:'border-cyan-500/20' };

  const byWeek: Record<number, Session[]> = {};
  sessions.forEach(s => { if (!byWeek[s.weekNumber]) byWeek[s.weekNumber] = []; byWeek[s.weekNumber].push(s); });

  const editingSession = editingId ? sessions.find(s => s.id === editingId) : null;
  const handleSessionClick = (id: string) => {
    setHighlightedId(id);
    setTimeout(() => setHighlightedId(null), 3000);
  };

  // Calendar grid course key: when showing both, still use cy4310 as the reference key
  const gridCourseKey: CourseKey = activeCourse;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-blue-400"/>Class Calendar
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            {calendarViewMode === 'visual'
              ? 'Click any event in the calendar to jump to its details below.'
              : 'Syllabus-style table view — copy and paste into any document.'}
            {!isInstructor && activeSection && (
              <span className={cn('ml-2 font-semibold', activeCourse === 'cy4310' ? 'text-blue-400' : activeCourse === 'itsy1300' ? 'text-teal-400' : 'text-cyan-400')}>
                · {activeSection.courseCode} — {activeSection.title}
              </span>
            )}
          </p>
        </div>

        {/* View toggle + instructor hint */}
        <div className="flex items-center gap-3 flex-wrap">
          {isInstructor && calendarViewMode === 'visual' && (
            <p className="text-xs text-slate-500 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2">
              ✏️ Click the pencil icon on any session to edit
            </p>
          )}
          {/* Visual / Table toggle */}
          <div className="flex items-center gap-1 bg-slate-900 rounded-xl p-1 border border-slate-700">
            <button
              onClick={() => setCalendarViewMode('visual')}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all',
                calendarViewMode === 'visual'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200',
              )}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Calendar
            </button>
            <button
              onClick={() => setCalendarViewMode('table')}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all',
                calendarViewMode === 'table'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200',
              )}
            >
              <Table2 className="w-3.5 h-3.5" />
              Table
            </button>
          </div>
        </div>
      </div>

      {/* Instructor 'all' mode banner — shows color legend */}
      {showBothForInstructor && (
        <div className="flex items-center gap-4 bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 flex-wrap">
          <span className="text-xs text-slate-400">Showing all courses:</span>
          {(Object.entries(COURSE_CLR) as [keyof typeof COURSE_CLR, typeof COURSE_CLR[keyof typeof COURSE_CLR]][]).map(([, clr]) => (
            <span key={clr.label} className="flex items-center gap-1.5 text-xs text-slate-300 font-medium">
              <span className={`w-3 h-3 rounded-sm ${clr.eventBg}`} />
              {clr.label}
            </span>
          ))}
          <span className="text-xs text-slate-500 ml-auto">Use the toggle above to filter by course</span>
        </div>
      )}

      {/* ── View: Calendar (default) or Table ── */}
      {calendarViewMode === 'table' ? (
        <TableView
          sessions={sessions}
          courseCode={showBothForInstructor ? 'All Courses' : courseInfo.code}
          courseTitle={showBothForInstructor ? 'CYBR 4310 + ITSY 2301 + ITSY 1300' : courseInfo.title}
        />
      ) : (
        <>
          {/* Outlook-style Week/Month Calendar */}
          <WeekCalendarView sessions={sessions} onSessionClick={handleSessionClick} courseKey={gridCourseKey} />

      {/* Course info banner — shown when viewing a single course */}
      {!showBothForInstructor && (
        <div className={cn('rounded-2xl border p-5', courseInfo.accentBg, courseInfo.accentBorder)}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className={cn('text-xs font-black px-2.5 py-1 rounded-lg border', courseInfo.accentBg, courseInfo.accentBorder, courseInfo.color)}>{courseInfo.code}</span>
                <span className="text-xs text-slate-500 font-mono">CRN {courseInfo.crn}</span>
                <span className={cn('text-xs px-2 py-0.5 rounded-full border', courseInfo.fmt === 'Hybrid' ? 'bg-amber-500/10 text-amber-300 border-amber-500/20' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20')}>{courseInfo.fmt}</span>
              </div>
              <h2 className="text-xl font-bold text-slate-100">{courseInfo.title}</h2>
              <div className="flex flex-wrap gap-4 mt-2 text-xs text-slate-400">
                <span className="flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5"/>{courseInfo.days}</span>
                <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5"/>{courseInfo.time}</span>
                <span>{courseInfo.start} → {courseInfo.end} · {courseInfo.weeks} weeks</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['in-person','virtual'] as Format[]).map(f => (
                <span key={f} className={cn('text-xs flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-medium', FMT[f].bg, FMT[f].text, FMT[f].border)}>{FMT[f].icon}{FMT[f].label}</span>
              ))}
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-700/50">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400 font-medium">Course Progress</span>
              <span className="text-xs font-bold text-slate-300">{pastCount} / {sessions.length} sessions</span>
            </div>
            <div className="h-2 bg-slate-700 rounded-full overflow-hidden mb-3">
              <div className="h-full bg-gradient-to-r from-blue-600 to-cyan-500 rounded-full transition-all duration-500" style={{ width: `${progressPct}%` }}/>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { label:'Total Sessions', value:sessions.length, color:'text-slate-100' },
                { label:'Completed', value:pastCount, color:'text-emerald-400' },
                { label:'Remaining', value:upcomingCount, color:'text-blue-400' },
                { label:activeCourse === 'itsy2301' ? 'Virtual Sessions' : 'In-Person', value:activeCourse === 'itsy2301' ? virtualCount : inPersonCount, color:activeCourse === 'itsy2301' ? 'text-blue-300' : 'text-emerald-300' },
              ].map(s => (
                <div key={s.label} className="bg-slate-800/60 rounded-xl p-2.5 text-center">
                  <p className={cn('text-lg font-black', s.color)}>{s.value}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Session list */}
      <div>
        <h2 className="text-base font-bold text-slate-300 mb-4 flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-slate-500"/>
          {showBothForInstructor ? 'All Sessions (All Courses)' : 'All Sessions'}
        </h2>
        <div className="space-y-8">
          {Object.entries(byWeek).map(([weekNum, weekSessions]) => {
            const allPast = weekSessions.every(s => isPast(s.date));
            const hasNext = weekSessions.some(s => nextSession?.id === s.id);
            return (
              <div key={weekNum}>
                <div className="flex items-center gap-3 mb-3">
                  <div className={cn('text-xs font-bold px-3 py-1 rounded-full border shrink-0',
                    hasNext ? 'bg-blue-500/20 text-blue-300 border-blue-500/30' :
                    allPast ? 'bg-slate-800 text-slate-500 border-slate-700' :
                    'bg-slate-800 text-slate-400 border-slate-700',
                  )}>
                    Week {weekNum}{hasNext && ' · Current'}{allPast && ' · Done ✓'}
                  </div>
                  <div className="flex-1 h-px bg-slate-700/60"/>
                  <span className="text-xs text-slate-600 shrink-0">{weekSessions.map(s => fmtDate(s.date)).join(' · ')}</span>
                </div>
                <div className="space-y-2">
                  {weekSessions.map(s => (
                    <SessionCard key={s.id} session={s}
                      isNext={nextSession?.id === s.id}
                      isInstructor={isInstructor}
                      highlighted={highlightedId === s.id}
                      onEdit={sess => setEditingId(sess.id)}/>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
        </>
      )}

      {editingSession && (
        <EditModal session={editingSession} onCancel={() => setEditingId(null)}
          onSave={patch => { setEdits(prev => ({ ...prev, [editingSession.id]: { ...(prev[editingSession.id] ?? {}), ...patch } })); setEditingId(null); }}/>
      )}
    </div>
  );
}

