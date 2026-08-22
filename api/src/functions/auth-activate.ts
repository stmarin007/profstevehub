import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { v4 as uuidv4 } from 'uuid';
import { usersTable, usernameIndexTable, codesTable, studentCoursesTable, ensureTables } from '../lib/db';
import { hashPassword, createSession, sessionCookie } from '../lib/auth';
import type { User, UsernameIndex, EnrollmentCode, StudentCourse } from '../lib/types';

async function handler(req: HttpRequest, _ctx: InvocationContext): Promise<HttpResponseInit> {
  await ensureTables();

  const body = await req.json() as {
    code?: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    email?: string;
    password?: string;
  };

  const { code, firstName, lastName, username, email, password } = body;

  if (!code || !firstName || !lastName || !username || !email || !password) {
    return { status: 400, jsonBody: { error: 'All fields are required' } };
  }
  if (password.length < 8) {
    return { status: 400, jsonBody: { error: 'Password must be at least 8 characters' } };
  }
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    return { status: 400, jsonBody: { error: 'Username: 3–20 characters, letters/numbers/underscores only' } };
  }

  // Validate enrollment code
  let enrollmentCode: EnrollmentCode;
  try {
    enrollmentCode = await codesTable().getEntity<EnrollmentCode>('codes', code.toUpperCase().trim());
  } catch {
    return { status: 400, jsonBody: { error: 'Invalid enrollment code. Check with your instructor.' } };
  }

  if (enrollmentCode.used) {
    return { status: 400, jsonBody: { error: 'This enrollment code has already been used.' } };
  }
  if (new Date(enrollmentCode.expiresAt) < new Date()) {
    return { status: 400, jsonBody: { error: 'This enrollment code has expired. Please ask your instructor for a new one.' } };
  }

  const normalizedEmail    = email.toLowerCase().trim();
  const normalizedUsername = username.toLowerCase().trim();

  // Check if username is already taken (only relevant for new accounts)
  let existingUser: User | null = null;
  try {
    existingUser = await usersTable().getEntity<User>('users', normalizedEmail);
  } catch { /* new user */ }

  if (!existingUser) {
    // Username uniqueness check
    try {
      await usernameIndexTable().getEntity('usernames', normalizedUsername);
      return { status: 400, jsonBody: { error: 'That username is already taken. Please choose another.' } };
    } catch { /* available */ }
  }

  let publicUser;
  let isReturningStudent = false;

  if (existingUser) {
    // Returning student — just enroll in the new course
    isReturningStudent = true;
    publicUser = {
      email: existingUser.rowKey,
      userId: existingUser.userId,
      username: existingUser.username,
      firstName: existingUser.firstName,
      lastName: existingUser.lastName,
      role: existingUser.role,
    };
  } else {
    // Brand-new student account
    const passwordHash = await hashPassword(password);
    const userId = uuidv4();

    const newUser: User = {
      partitionKey: 'users',
      rowKey: normalizedEmail,
      userId,
      username: normalizedUsername,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      passwordHash,
      role: 'student',
      createdAt: new Date().toISOString(),
    };
    await usersTable().createEntity(newUser);

    const usernameIndex: UsernameIndex = {
      partitionKey: 'usernames',
      rowKey: normalizedUsername,
      email: normalizedEmail,
    };
    await usernameIndexTable().createEntity(usernameIndex);

    publicUser = {
      email: normalizedEmail,
      userId,
      username: normalizedUsername,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      role: 'student' as const,
    };
  }

  // Enroll student in course
  const courseEnrollment: StudentCourse = {
    partitionKey: normalizedEmail,
    rowKey: enrollmentCode.courseId,
    courseName: enrollmentCode.courseName,
    enrolledAt: new Date().toISOString(),
  };
  await studentCoursesTable().upsertEntity(courseEnrollment, 'Replace');

  // Mark code as used
  await codesTable().updateEntity({
    partitionKey: 'codes',
    rowKey: code.toUpperCase().trim(),
    used: true,
    usedBy: normalizedEmail,
  }, 'Merge');

  const token = await createSession(publicUser);

  return {
    status: 200,
    headers: { 'Set-Cookie': sessionCookie(token) },
    jsonBody: {
      ...publicUser,
      isReturningStudent,
      enrolledCourse: {
        courseId: enrollmentCode.courseId,
        courseName: enrollmentCode.courseName,
      },
    },
  };
}

app.http('auth-activate', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'auth/activate',
  handler,
});
