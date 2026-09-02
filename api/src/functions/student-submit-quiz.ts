import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizzesTable, quizSubmissionsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';

interface Question {
  id: string;
  type: string; // 'multiple_choice' | 'true_false' | 'text_input' (underscores) — or legacy hyphens
  correctAnswer: string | number | number[]; // index for MC/TF, string for text, array for multi-correct
  points: number;
  explanation?: string;
}

function normalizeType(t: string): string {
  // Normalize both hyphen and underscore variants
  return t.replace(/-/g, '_'); // 'multiple-choice' → 'multiple_choice'
}

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    const body = await req.json() as { quizId?: string; courseId?: string; answers?: Record<string, string> };
    const { quizId, courseId, answers } = body;
    if (!quizId || !courseId || !answers) return { status: 400, jsonBody: { error: 'quizId, courseId, and answers required' } };

    // Check already submitted
    try {
      await quizSubmissionsTable().getEntity(user.email, quizId);
      return { status: 409, jsonBody: { error: 'Already submitted — no retakes allowed' } };
    } catch { /* good, not submitted yet */ }

    // Fetch quiz
    let quizEntity: any;
    try {
      quizEntity = await quizzesTable().getEntity(courseId, quizId);
    } catch {
      return { status: 404, jsonBody: { error: 'Quiz not found' } };
    }

    // Check time window
    const now = new Date().toISOString();
    if (quizEntity.availableFrom && now < quizEntity.availableFrom) {
      return { status: 403, jsonBody: { error: 'Quiz not yet available' } };
    }
    if (quizEntity.availableTo && now > quizEntity.availableTo) {
      return { status: 403, jsonBody: { error: 'Quiz window has closed' } };
    }

    const questions: Question[] = JSON.parse(quizEntity.questionsJson ?? '[]');

    // ── Grade ────────────────────────────────────────────────────────────────
    let score = 0;
    let maxScore = 0;
    const results: Record<string, {
      correct: boolean; correctAnswer: string | number | number[];
      explanation?: string; type: string; pointsEarned: number; pointsMax: number;
    }> = {};

    for (const q of questions) {
      maxScore += q.points;
      const rawAnswer = (answers[q.id] ?? '').trim();
      const type = normalizeType(q.type);
      let correct = false;

      if (type === 'multiple_choice' || type === 'true_false') {
        const studentIdx = parseInt(rawAnswer, 10);
        if (!isNaN(studentIdx)) {
          const ca = q.correctAnswer;
          if (Array.isArray(ca)) {
            // Multi-correct: student gets credit if they picked any correct answer
            correct = ca.map(Number).includes(studentIdx);
          } else {
            correct = studentIdx === Number(ca);
          }
        }
      } else if (type === 'text_input' || type === 'text-input') {
        // Auto-grade: case-insensitive, trimmed comparison
        const studentText = rawAnswer.toLowerCase();
        const correctText = String(q.correctAnswer ?? '').trim().toLowerCase();
        correct = studentText === correctText;
      }

      if (correct) score += q.points;
      results[q.id] = {
        correct,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        type: q.type,
        pointsEarned: correct ? q.points : 0,
        pointsMax: q.points,
      };
    }

    // Save submission
    await quizSubmissionsTable().upsertEntity({
      partitionKey: user.email,
      rowKey: quizId,
      courseId,
      quizId,
      answersJson: JSON.stringify(answers),
      score,
      maxScore,
      submittedAt: new Date().toISOString(),
    }, 'Replace');

    return { status: 200, jsonBody: { score, maxScore, results } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('student-submit-quiz', { methods: ['POST'], authLevel: 'anonymous', route: 'student/submit-quiz', handler });
