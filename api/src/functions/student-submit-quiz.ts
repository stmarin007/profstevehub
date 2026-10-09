import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { quizzesTable, quizSubmissionsTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import { parseCourseTime } from '../lib/time';

interface Question {
  id: string;
  text: string;
  type: string;
  options?: string[];
  correctAnswer: string | number | number[];
  points: number;
  explanation?: string;
}

// ── Text normalizer ───────────────────────────────────────────────────────────
// Strips punctuation, normalises whitespace, lowercases — handles "NAT." === "NAT"
function normalizeText(str: string): string {
  return str.trim().toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

function normalizeType(t: string): string {
  return t.replace(/-/g, '_');
}

// Resolve correct answer to human-readable text using full question data (server has options)
function resolveAnswerText(q: Question): string {
  const type = normalizeType(q.type);
  const opts = q.options ?? [];
  if (type === 'true_false') {
    const idx = Number(q.correctAnswer);
    return idx === 0 ? 'True' : 'False';
  }
  if (type === 'multiple_choice') {
    const ca = q.correctAnswer;
    if (Array.isArray(ca)) {
      return ca.map(idx => opts[Number(idx)] ?? `Option ${idx}`).join(', ');
    }
    const idx = Number(ca);
    return opts[idx] ?? String(ca);
  }
  // text_input: return first pipe-separated alternative only
  return String(q.correctAnswer).split('|')[0].trim();
}

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  try {
    await ensureTables();
    const user = await getSessionUser(req);
    if (!user) return { status: 401, jsonBody: { error: 'Not authenticated' } };

    const body = await req.json() as { quizId?: string; courseId?: string; answers?: Record<string, string | number[]> };
    const { quizId, courseId, answers } = body;
    if (!quizId || !courseId || !answers) return { status: 400, jsonBody: { error: 'quizId, courseId, and answers required' } };

    // Check already submitted
    try {
      await quizSubmissionsTable().getEntity(user.email, quizId);
      return { status: 409, jsonBody: { error: 'Already submitted — no retakes allowed' } };
    } catch { /* good, not submitted yet */ }

    // Fetch quiz
    let quizEntity: any;
    try { quizEntity = await quizzesTable().getEntity(courseId, quizId); }
    catch { return { status: 404, jsonBody: { error: 'Quiz not found' } }; }

    // Check time window
    const nowMs = Date.now();
    if (quizEntity.availableFrom && nowMs < parseCourseTime(quizEntity.availableFrom)) return { status: 403, jsonBody: { error: 'Quiz not yet available' } };
    if (quizEntity.availableTo   && nowMs > parseCourseTime(quizEntity.availableTo))   return { status: 403, jsonBody: { error: 'Quiz window has closed' } };

    // Audience check
    const audienceMode = quizEntity.audienceMode ?? 'all';
    if (audienceMode === 'selected') {
      let allowed: string[] = [];
      try { allowed = JSON.parse(quizEntity.allowedStudentsJson ?? '[]'); } catch {}
      if (!allowed.includes(user.email)) return { status: 403, jsonBody: { error: 'You are not authorized to submit this quiz' } };
    }

    const questions: Question[] = JSON.parse(quizEntity.questionsJson ?? '[]');

    // ── Grade ─────────────────────────────────────────────────────────────────
    let score = 0;
    let maxScore = 0;
    let hasPendingGrade = false;

    const results: Record<string, {
      questionText: string; type: string;
      correct: boolean; pendingManualGrade: boolean;
      studentAnswer: string | number | number[];
      correctAnswer: string | number | number[];
      correctAnswerText: string;
      explanation?: string; pointsEarned: number; pointsMax: number;
    }> = {};

    for (const q of questions) {
      maxScore += q.points;
      const type = normalizeType(q.type);
      let correct = false;
      let pendingManualGrade = false;

      if (type === 'multiple_choice' || type === 'true_false') {
        const ca = q.correctAnswer;
        const rawAnswer = answers[q.id];
        if (Array.isArray(ca)) {
          const studentSelections: number[] = Array.isArray(rawAnswer)
            ? rawAnswer.map(Number)
            : String(rawAnswer ?? '').split(',').map(Number).filter(n => !isNaN(n));
          const correctSet  = new Set(ca.map(Number));
          const studentSet  = new Set(studentSelections);
          correct = studentSet.size === correctSet.size && [...correctSet].every(c => studentSet.has(c));
        } else {
          const studentIdx = parseInt(String(rawAnswer ?? ''), 10);
          if (!isNaN(studentIdx)) correct = studentIdx === Number(ca);
        }
      } else if (type === 'text_input' || type === 'text-input') {
        const studentNorm = normalizeText(String(answers[q.id] ?? ''));
        // Accept pipe-separated alternatives: "NAT | Network Address Translation"
        const acceptedAnswers = String(q.correctAnswer ?? '').split('|').map(normalizeText).filter(a => a.length > 0);
        correct = acceptedAnswers.some(ca => ca === studentNorm);

        // If not auto-correct AND student actually answered → flag for manual review
        if (!correct && studentNorm.length > 0) {
          pendingManualGrade = true;
          hasPendingGrade = true;
        }
      }

      if (correct) score += q.points;

      results[q.id] = {
        questionText: q.text ?? '',
        type: q.type,
        correct,
        pendingManualGrade,
        studentAnswer: answers[q.id] ?? '',
        correctAnswer: q.correctAnswer,
        correctAnswerText: resolveAnswerText(q),
        explanation: q.explanation,
        pointsEarned: correct ? q.points : 0,
        pointsMax: q.points,
      };
    }

    // Save submission (includes full resultsJson for detailed report)
    await quizSubmissionsTable().upsertEntity({
      partitionKey: user.email,
      rowKey: quizId,
      courseId,
      quizId,
      answersJson: JSON.stringify(answers),
      resultsJson: JSON.stringify(results),
      score,
      maxScore,
      pendingGrade: hasPendingGrade,
      submittedAt: new Date().toISOString(),
    }, 'Replace');

    // Return summary results to the frontend
    const frontendResults: Record<string, { correct: boolean; correctAnswer: string | number | number[]; correctAnswerText: string; explanation?: string; type: string; pendingManualGrade: boolean }> = {};
    for (const [qId, r] of Object.entries(results)) {
      frontendResults[qId] = { correct: r.correct, correctAnswer: r.correctAnswer, correctAnswerText: r.correctAnswerText, explanation: r.explanation, type: r.type, pendingManualGrade: r.pendingManualGrade };
    }

    return { status: 200, jsonBody: { score, maxScore, pendingGrade: hasPendingGrade, results: frontendResults } };
  } catch (e: any) {
    return { status: 500, jsonBody: { error: e?.message } };
  }
}

app.http('student-submit-quiz', { methods: ['POST'], authLevel: 'anonymous', route: 'student/submit-quiz', handler });
