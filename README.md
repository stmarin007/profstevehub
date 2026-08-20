# Collin College — Cybersecurity Program

> Instructor: Sergio Marin | Collin College, Frisco/McKinney, TX

This repository contains teaching materials, course content, custom labs, and resources for Cybersecurity courses taught at Collin College.

## Courses

| Semester | Course | Title |
|---|---|---|
| Spring 2026 | ITSY 2343 | Computer Forensics |
| Fall 2026 | CYBR 4310 | Penetration Testing |
| Fall 2026 | ITSY 2301 | Network Security, Firewalls & VPNs |

## Repository Structure

```
Collin_College_Cyber/
├── shared_resources/          ← Cross-course materials (networking, Linux, templates)
├── Spring_2026_Courses/
│   └── ITSY2343_Computer_Forensics/
└── Fall_2026_Courses/
    ├── CYBR_4310_Penetration_Testing/
    └── ITSY_2301_Network_Firewalls_and_Network_Security/
```

### Per-Course Folder Structure

Each course follows this standard template:

```
[COURSE]/
├── _instructor_only/     ← 🔒 PRIVATE — not in this repo (see private repo)
├── course_content/       ← 📚 Slides, schedules, module notes
│   └── modules/          ← Per-module: slides/, notes/, resources/
├── labs/                 ← 🧪 Custom labs and lab resources
├── assignments/
│   └── templates/        ← Blank templates for students
├── live_session/         ← ⚡ Code snippets, demos, session notes from class
├── resources/            ← 🔧 Tools, references, threat intel
└── final_project/
    └── guidelines/       ← Project guidelines and templates
```

> **Note:** `_instructor_only/` folders, student `_submissions/`, and attendance files are excluded from this public repository. A separate **private repository** contains those materials.

## For Other Instructors

Feel free to fork and adapt these materials for your own courses. Attribution appreciated but not required. If you improve something, consider submitting a pull request!

## Website

🔗 **[Cyber Hub — Coming Soon]** — A companion website for live class sessions, resource sharing, and student collaboration. Built with Next.js, mobile-first.

---

*Last updated: Fall 2026*
