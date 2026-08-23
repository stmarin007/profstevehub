import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { codesTable, studentCoursesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import type { EnrollmentCode, StudentCourse } from '../lib/types';

// Valid code format: PREFIX-XXXX-XXXX (e.g. CYBR-AB12-CD34)
const CODE_PATTERN = /^[A-Z]{2,6}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  await ensureTables();

  const user = await getSessionUser(req);
  if (!user || user.role !== 'student') {
    return { status: 403, jsonBody: { error: 'Student access required' } };
  }

  let body: { code?: string };
  try {
    body = await req.json() as { code?: string };
  } catch {
    return { status: 400, jsonBody: { error: 'Invalid request body' } };
  }

  // Sanitize: keep only letters, numbers, hyphens
  const code = (body.code ?? '').toUpperCase().replace(/[^A-Z0-9-]/g, '').trim();

  if (!code) {
    return { status: 400, jsonBody: { error: 'Enrollment code is required' } };
  }
  if (!CODE_PATTERN.test(code)) {
    return { status: 400, jsonBody: { error: 'Invalid code format. It should look like CYBR-AB12-CD34.' } };
  }

  // Validate the code exists in Table Storage
  let enrollmentCode: EnrollmentCode;
  try {
    enrollmentCode = await codesTable().getEntity<EnrollmentCode>('codes', code);
  } catch {
    return { status: 400, jsonBody: { error: 'Enrollment code not found. Check with your instructor.' } };
  }

  if (enrollmentCode.used) {
    return { status: 400, jsonBody: { error: 'This enrollment code has already been used.' } };
  }
  if (new Date(enrollmentCode.expiresAt) < new Date()) {
    return { status: 400, jsonBody: { error: 'This enrollment code has expired. Ask your instructor for a new one.' } };
  }

  // Check if already enrolled in this course
  try {
    await studentCoursesTable().getEntity(user.email, enrollmentCode.courseId);
    return { status: 400, jsonBody: { error: 'You are already enrolled in this course.' } };
  } catch { /* not enrolled — proceed */ }

  // Enroll student in the course
  const courseEnrollment: StudentCourse = {
    partitionKey: user.email,
    rowKey: enrollmentCode.courseId,
    courseName: enrollmentCode.courseName,
    enrolledAt: new Date().toISOString(),
  };
  try {
    await studentCoursesTable().upsertEntity(courseEnrollment, 'Replace');
  } catch {
    return { status: 500, jsonBody: { error: 'Failed to enroll in course. Please try again.' } };
  }

  // Mark code as used
  try {
    await codesTable().updateEntity({
      partitionKey: 'codes',
      rowKey: code,
      used: true,
      usedBy: user.email,
    }, 'Merge');
  } catch { /* non-fatal — enrollment already succeeded */ }

  return {
    status: 200,
    jsonBody: {
      courseId: enrollmentCode.courseId,
      courseName: enrollmentCode.courseName,
    },
  };
}

app.http('student-add-course', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'student/add-course',
  handler,
});
