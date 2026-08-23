import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { codesTable, studentCoursesTable, ensureTables } from '../lib/db';
import { getSessionUser } from '../lib/auth';
import type { EnrollmentCode, StudentCourse } from '../lib/types';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  await ensureTables();

  const user = await getSessionUser(req);
  if (!user || user.role !== 'student') {
    return { status: 403, jsonBody: { error: 'Student access required' } };
  }

  const body = await req.json() as { code?: string };
  const code = (body.code ?? '').toUpperCase().trim();

  if (!code) {
    return { status: 400, jsonBody: { error: 'Enrollment code is required' } };
  }

  // Validate the code
  let enrollmentCode: EnrollmentCode;
  try {
    enrollmentCode = await codesTable().getEntity<EnrollmentCode>('codes', code);
  } catch {
    return { status: 400, jsonBody: { error: 'Invalid enrollment code. Check with your instructor.' } };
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
  await studentCoursesTable().upsertEntity(courseEnrollment, 'Replace');

  // Mark code as used
  await codesTable().updateEntity({
    partitionKey: 'codes',
    rowKey: code,
    used: true,
    usedBy: user.email,
  }, 'Merge');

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
