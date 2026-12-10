import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { studentGradesTable, studentCoursesTable, usersTable, assignmentsTable, assignmentSubmissionsTable, quizzesTable, quizSubmissionsTable, rubricsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { ATTENDANCE_COURSES, loadAttendance, summarize } from '../lib/attendance';

const DEFAULT_RUBRICS: Record<string, { id: string; name: string; weight: number }[]> = {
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

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    try { await ensureTables(); } catch (e) { console.error('[instructor-grades] ensureTables:', e); }

    const user = await getSessionUser(req);
    if (!user || user.role !== 'instructor') return { status: 403, jsonBody: { error: 'Forbidden' } };

    const courseId = req.query.get('courseId') ?? '';
    if (!courseId) return { status: 400, jsonBody: { error: 'courseId required' } };

    // Get rubric (custom or default)
    let rubric: { id: string; name: string; weight: number }[] = DEFAULT_RUBRICS[courseId] ?? [];
    try {
      const re = await rubricsTable().getEntity<any>('rubrics', courseId);
      rubric = JSON.parse(re.categoriesJson);
    } catch { /* use default */ }

    // Fetch all published quizzes for this course once (reused per student)
    const quizList: { quizId: string; title: string; maxScore: number }[] = [];
    for await (const q of quizzesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}' and published eq true` } })) {
      let questions: any[] = [];
      try { questions = JSON.parse((q as any).questionsJson ?? '[]'); } catch {}
      const qMax = questions.reduce((s: number, qst: any) => s + (qst.points ?? 0), 0);
      quizList.push({ quizId: q.rowKey as string, title: (q as any).title ?? '', maxScore: qMax });
    }

    // Attendance data (ITSY 1371 only) — loaded once, summarized per student
    const attendanceData = ATTENDANCE_COURSES.has(courseId) ? await loadAttendance(courseId) : null;

    // Get enrolled students
    const enrolledEmails: string[] = [];
    const droppedInfo: Record<string, { droppedAt: string; lastAttendanceDate: string }> = {};
    for await (const entity of studentCoursesTable().listEntities()) {
      if ((entity.rowKey as string) !== courseId) continue;
      enrolledEmails.push(entity.partitionKey as string);
      if ((entity as any).status === 'dropped') {
        droppedInfo[entity.partitionKey as string] = { droppedAt: (entity as any).droppedAt ?? '', lastAttendanceDate: (entity as any).lastAttendanceDate ?? '' };
      }
    }

    // Build student map
    const studentMap: Record<string, { email: string; firstName: string; lastName: string; username: string; grades: Record<string, { points: number; maxPoints: number }> }> = {};
    for (const email of enrolledEmails) {
      try {
        const u = await usersTable().getEntity<any>('users', email);
        studentMap[email] = { email, firstName: u.firstName ?? '', lastName: u.lastName ?? '', username: u.username ?? '', grades: {} };
      } catch {
        studentMap[email] = { email, firstName: email, lastName: '', username: '', grades: {} };
      }
    }

    // For each student, compute grades per rubric category
    for (const email of enrolledEmails) {
      const grades: Record<string, { points: number; maxPoints: number }> = {};

      for (const cat of rubric) {

        // ── Attendance (ITSY 1371 only): aggregate from attendance check-ins ──
        if (attendanceData && /attendance/i.test(cat.name)) {
          const a = summarize(attendanceData, email);
          if (a.counted > 0) grades[cat.id] = { points: a.present, maxPoints: a.counted };
          continue;
        }

        // ── Quiz / Quizzes: aggregate from QuizSubmissions ────────────────────
        if (/quiz(zes)?/i.test(cat.name)) {
          if (quizList.length > 0) {
            let totalEarned = 0, totalMax = 0;
            for (const quiz of quizList) {
              totalMax += quiz.maxScore;
              try {
                const sub = await quizSubmissionsTable().getEntity<any>(email, quiz.quizId);
                totalEarned += sub.score ?? 0;
              } catch {}
            }
            if (totalMax > 0) grades[cat.id] = { points: totalEarned, maxPoints: totalMax };
          }
          continue;
        }

        // ── Assignment-driven categories ──────────────────────────────────────
        const catAssignments: { id: string; maxPoints: number }[] = [];
        for await (const a of assignmentsTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}'` } })) {
          if ((a as any).published && (a as any).categoryId === cat.id) {
            catAssignments.push({ id: a.rowKey as string, maxPoints: (a as any).maxPoints ?? 0 });
          }
        }

        if (catAssignments.length > 0) {
          let earned = 0, total = 0;
          for (const asgn of catAssignments) {
            total += asgn.maxPoints;
            try {
              const sub = await assignmentSubmissionsTable().getEntity<any>(asgn.id, email);
              if (sub.status === 'graded' && sub.points != null) earned += Number(sub.points);
            } catch {}
          }
          grades[cat.id] = { points: earned, maxPoints: total };
          continue;
        }

        // ── Fallback: manual StudentGrades entry ──────────────────────────────
        try {
          const g = await studentGradesTable().getEntity<any>(email, `${courseId}:${cat.id}`);
          grades[cat.id] = { points: g.points ?? 0, maxPoints: g.maxPoints ?? 0 };
        } catch { /* no grade yet */ }
      }

      if (studentMap[email]) studentMap[email].grades = grades;
    }

    // Dropped students are returned separately and never mixed into the class list/averages
    const all = Object.values(studentMap);
    const students = all.filter(s => !droppedInfo[s.email]);
    const droppedStudents = all.filter(s => droppedInfo[s.email]).map(s => ({ ...s, ...droppedInfo[s.email] }));
    return { status: 200, jsonBody: { students, droppedStudents } };
  } catch (e: any) {
    console.error('[instructor-grades] fatal:', e);
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('instructor-grades', { methods: ['GET'], authLevel: 'anonymous', route: 'instructor/grades', handler });
