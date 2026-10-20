import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentGradesTable, rubricsTable, studentCoursesTable, assignmentsTable, assignmentSubmissionsTable, quizzesTable, quizSubmissionsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { ATTENDANCE_COURSES, loadAttendance, summarize } from '../lib/attendance';

interface RubricCategory { id: string; name: string; weight: number; description?: string; }

const DEFAULT_RUBRICS: Record<string, RubricCategory[]> = {
  'sec-cy1-f26': [
    { id: 'cat-cy-1', name: 'Quizzes',                  weight: 14 },
    { id: 'cat-cy-2', name: 'Labs',                     weight: 26 },
    { id: 'cat-cy-3', name: 'Scenario Assignments',     weight: 10 },
    { id: 'cat-cy-4', name: 'Discussions',              weight: 10 },
    { id: 'cat-cy-5', name: 'Final Project/Final Exam', weight: 40 },
  ],
  'sec-ns1-f26': [
    { id: 'cat-ns-1', name: 'Discussion Questions',       weight: 10 },
    { id: 'cat-ns-2', name: 'Labs',                       weight: 15 },
    { id: 'cat-ns-3', name: 'Quiz',                       weight: 25 },
    { id: 'cat-ns-4', name: 'Assignments - Mid Term',     weight: 14 },
    { id: 'cat-ns-5', name: 'Final Exam - Final Project', weight: 36 },
  ],
  'sec-os1-f26': [
    { id: 'cat-os-1', name: 'Attendance',                         weight: 10 },
    { id: 'cat-os-2', name: 'In-Class Assignments/Participation', weight: 20 },
    { id: 'cat-os-3', name: 'In-Class Quizzes',                   weight: 10 },
    { id: 'cat-os-4', name: 'Applied Analysis Assignments',       weight: 16 },
    { id: 'cat-os-5', name: 'Discussions',                        weight: 10 },
    { id: 'cat-os-6', name: 'Final Project',                      weight: 34 },
  ],
};

const COURSE_NAMES: Record<string, string> = {
  'sec-cy1-f26': 'CYBR 4310 — Penetration Testing',
  'sec-ns1-f26': 'ITSY 2301 — Firewalls and Network Security',
  'sec-os1-f26': 'ITSY 1371 — OSINT and Introductory Security Analysis',
};

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    try { await ensureTables(); } catch {}
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    const email = user.email;

    // Get enrolled courses
    const courseIds: string[] = [];
    for await (const sc of studentCoursesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${email}'` } })) {
      courseIds.push(sc.rowKey as string);
    }

    const result = [];
    for (const courseId of courseIds) {
      // Get rubric
      let rubric: RubricCategory[] = DEFAULT_RUBRICS[courseId] ?? [];
      try {
        const re = await rubricsTable().getEntity<{ categoriesJson: string }>('rubrics', courseId);
        rubric = JSON.parse(re.categoriesJson);
      } catch { /* use default */ }

      // Get all published assignments for this course, grouped by category
      const assignmentsByCat: Record<string, { id: string; maxPoints: number }[]> = {};
      for await (const a of assignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
        if (!(a as any).published) continue;
        const catId = (a as any).categoryId as string;
        if (!assignmentsByCat[catId]) assignmentsByCat[catId] = [];
        assignmentsByCat[catId].push({ id: a.rowKey as string, maxPoints: (a as any).maxPoints ?? 0 });
      }

      // Compute grade per rubric category + per-item breakdown
      const grades: Record<string, { points: number; maxPoints: number; feedback: string; gradedAt: string; assignmentCount: number }> = {};
      const assignmentGrades: Record<string, { assignmentId: string; title: string; points: number | null; maxPoints: number; status: string }[]> = {};

      // Attendance (ITSY 1371 only) — computed live from AttendanceSessions/Records
      const attendance = ATTENDANCE_COURSES.has(courseId) ? summarize(await loadAttendance(courseId), email) : null;

      for (const cat of rubric) {
        const catAssignments = assignmentsByCat[cat.id] ?? [];

        // ── Attendance category: aggregate from attendance check-ins ─────────
        if (attendance && /attendance/i.test(cat.name)) {
          if (attendance.counted > 0 || attendance.excused > 0) {
            if (attendance.counted > 0) {
              grades[cat.id] = { points: attendance.present, maxPoints: attendance.counted, feedback: '', gradedAt: '', assignmentCount: attendance.items.length };
            }
            assignmentGrades[cat.id] = attendance.items
              .filter(i => i.status !== 'pending')
              .map(i => ({
                assignmentId: i.sessionId,
                title: `${i.label} — ${i.status === 'present' ? 'Present' : i.status === 'excused' ? 'Excused' : 'Absent'}`,
                points: i.status === 'excused' ? null : i.status === 'present' ? 1 : 0,
                maxPoints: i.status === 'excused' ? 0 : 1,
                status: i.status === 'excused' ? 'excused' : 'graded',
              }));
          }
          continue;
        }

        // ── Quiz / Quizzes category: aggregate from QuizSubmissions ──────────
        if (/quiz(zes)?/i.test(cat.name)) {
          const quizItems: { assignmentId: string; title: string; points: number | null; maxPoints: number; status: string }[] = [];
          let totalEarned = 0, totalMax = 0;
          for await (const q of quizzesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}' and published eq true` } })) {
            const quizId = q.rowKey as string;
            const title  = (q as any).title ?? quizId;
            let questions: any[] = [];
            try { questions = JSON.parse((q as any).questionsJson ?? '[]'); } catch {}
            const qMax = questions.reduce((s: number, qst: any) => s + (qst.points ?? 0), 0);
            totalMax += qMax;
            let qScore: number | null = null;
            let status = 'not_submitted';
            try {
              const sub = await quizSubmissionsTable().getEntity<any>(email, quizId);
              qScore = sub.score ?? 0;
              totalEarned += qScore ?? 0;
              status = sub.pendingGrade ? 'submitted' : 'graded';
            } catch {}
            quizItems.push({ assignmentId: quizId, title, points: qScore, maxPoints: qMax, status });
          }
          if (quizItems.length > 0) {
            grades[cat.id] = { points: totalEarned, maxPoints: totalMax, feedback: '', gradedAt: '', assignmentCount: quizItems.length };
            assignmentGrades[cat.id] = quizItems;
          }
          continue; // Skip assignment / manual-grade fallback for quiz categories
        }

        // ── Assignment-driven category ────────────────────────────────────────
        if (catAssignments.length > 0) {
          let earned = 0, total = 0;
          const items: { assignmentId: string; title: string; points: number | null; maxPoints: number; status: string }[] = [];
          for (const asgn of catAssignments) {
            total += asgn.maxPoints;
            let title = asgn.id;
            try {
              const a = await assignmentsTable().getEntity<any>(courseId, asgn.id);
              title = (a as any).title ?? asgn.id;
            } catch {}
            let pts: number | null = null;
            let status = 'not_submitted';
            try {
              const sub = await assignmentSubmissionsTable().getEntity<any>(asgn.id, email);
              if (sub.status === 'graded' && sub.points != null) { pts = Number(sub.points); earned += pts; }
              status = sub.status ?? 'submitted';
            } catch {}
            items.push({ assignmentId: asgn.id, title, points: pts, maxPoints: asgn.maxPoints, status });
          }
          grades[cat.id] = { points: earned, maxPoints: total, feedback: '', gradedAt: '', assignmentCount: catAssignments.length };
          assignmentGrades[cat.id] = items;
        } else {
          // ── Fallback: manual StudentGrades entry ───────────────────────────
          try {
            const g = await studentGradesTable().getEntity<any>(email, `${courseId}:${cat.id}`);
            grades[cat.id] = {
              points: g.points ?? 0,
              maxPoints: g.maxPoints ?? 0,
              feedback: g.feedback ?? '',
              gradedAt: g.gradedAt ?? '',
              assignmentCount: 0,
            };
          } catch { /* no grade yet */ }
        }
      }

      result.push({ courseId, courseName: COURSE_NAMES[courseId] ?? courseId, rubric, grades, assignmentGrades });
    }

    return { status: 200, jsonBody: { courses: result } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('student-grades', { methods: ['GET'], authLevel: 'anonymous', route: 'student/grades', handler });
