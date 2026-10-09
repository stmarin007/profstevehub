import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizzesTable, quizSubmissionsTable, studentCoursesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { parseCourseTime } from '../lib/time';

interface Question {
  id: string; type: string; text: string; imageUrl?: string;
  options?: string[]; correctAnswer: string; points: number; explanation?: string;
}

function stripCorrectAnswer(q: Question) {
  const { correctAnswer, explanation, ...rest } = q;
  void explanation;
  return {
    ...rest,
    isMultiCorrect: Array.isArray(correctAnswer), // tell UI to show checkboxes, without revealing which are correct
  };
}

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    const email = user.email;
    const requestedCourseId = req.query.get('courseId') ?? '';

    // Get enrolled courseIds — restrict to requestedCourseId if provided
    const courseIds: string[] = [];
    for await (const sc of studentCoursesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${email}'` } })) {
      const cid = sc.rowKey as string;
      if (!requestedCourseId || cid === requestedCourseId) {
        courseIds.push(cid);
      }
    }

    const quizzes = [];
    for (const courseId of courseIds) {
      for await (const q of quizzesTable().listEntities({ queryOptions: { filter: `PartitionKey eq '${courseId}' and published eq true` } })) {
        const quizId = q.rowKey as string;

        // Check submission
        let submitted = false; let score: number | undefined; let maxScore: number | undefined; let submittedAt: string | undefined; let pendingGrade = false;
        try {
          const sub = await quizSubmissionsTable().getEntity<{ score: number; maxScore: number; submittedAt: string; pendingGrade?: boolean }>(email, quizId);
          submitted = true;
          score = sub.score;
          maxScore = sub.maxScore;
          submittedAt = sub.submittedAt;
          pendingGrade = sub.pendingGrade ?? false;
        } catch { /* not submitted */ }

        // Audience check: skip if restricted and student not in allowlist
        const audienceMode = (q as any).audienceMode ?? 'all';
        if (audienceMode === 'selected') {
          let allowed: string[] = [];
          try { allowed = JSON.parse((q as any).allowedStudentsJson ?? '[]'); } catch {}
          if (!allowed.includes(email)) continue;
        }

        let questions: Question[] = [];
        try { questions = JSON.parse((q as any).questionsJson ?? '[]'); } catch { /* ignore */ }

        quizzes.push({
          quizId,
          courseId,
          title: (q as any).title ?? '',
          description: (q as any).description ?? '',
          availableFrom: (q as any).availableFrom ?? '',
          availableTo: (q as any).availableTo ?? '',
          timeLimitMinutes: (q as any).timeLimitMinutes ?? null,
          questions: submitted ? [] : questions.map(stripCorrectAnswer),
          submitted,
          score,
          maxScore,
          submittedAt,
          pendingGrade,
          isOpen: (() => {
            const from = (q as any).availableFrom, to = (q as any).availableTo;
            const nowMs = Date.now();
            const fromOk = !from || parseCourseTime(from) <= nowMs;
            const toOk = !!to && nowMs <= parseCourseTime(to);
            return fromOk && toOk;
          })(),
        });
      }
    }

    return { status: 200, jsonBody: { quizzes } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('student-quizzes', { methods: ['GET'], authLevel: 'anonymous', route: 'student/quizzes', handler });
