"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const functions_1 = require("@azure/functions");
const uuid_1 = require("uuid");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
async function handler(req, _ctx) {
    await (0, db_1.ensureTables)();
    const body = await req.json();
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
    let enrollmentCode;
    try {
        enrollmentCode = await (0, db_1.codesTable)().getEntity('codes', code.toUpperCase().trim());
    }
    catch {
        return { status: 400, jsonBody: { error: 'Invalid enrollment code. Check with your instructor.' } };
    }
    if (enrollmentCode.used) {
        return { status: 400, jsonBody: { error: 'This enrollment code has already been used.' } };
    }
    if (new Date(enrollmentCode.expiresAt) < new Date()) {
        return { status: 400, jsonBody: { error: 'This enrollment code has expired. Please ask your instructor for a new one.' } };
    }
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedUsername = username.toLowerCase().trim();
    // Check if username is already taken (only relevant for new accounts)
    let existingUser = null;
    try {
        existingUser = await (0, db_1.usersTable)().getEntity('users', normalizedEmail);
    }
    catch { /* new user */ }
    if (!existingUser) {
        // Username uniqueness check
        try {
            await (0, db_1.usernameIndexTable)().getEntity('usernames', normalizedUsername);
            return { status: 400, jsonBody: { error: 'That username is already taken. Please choose another.' } };
        }
        catch { /* available */ }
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
    }
    else {
        // Brand-new student account
        const passwordHash = await (0, auth_1.hashPassword)(password);
        const userId = (0, uuid_1.v4)();
        const newUser = {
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
        await (0, db_1.usersTable)().createEntity(newUser);
        const usernameIndex = {
            partitionKey: 'usernames',
            rowKey: normalizedUsername,
            email: normalizedEmail,
        };
        await (0, db_1.usernameIndexTable)().createEntity(usernameIndex);
        publicUser = {
            email: normalizedEmail,
            userId,
            username: normalizedUsername,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            role: 'student',
        };
    }
    // Enroll student in course
    const courseEnrollment = {
        partitionKey: normalizedEmail,
        rowKey: enrollmentCode.courseId,
        courseName: enrollmentCode.courseName,
        enrolledAt: new Date().toISOString(),
    };
    await (0, db_1.studentCoursesTable)().upsertEntity(courseEnrollment, 'Replace');
    // Mark code as used
    await (0, db_1.codesTable)().updateEntity({
        partitionKey: 'codes',
        rowKey: code.toUpperCase().trim(),
        used: true,
        usedBy: normalizedEmail,
    }, 'Merge');
    const token = await (0, auth_1.createSession)(publicUser);
    return {
        status: 200,
        headers: { 'Set-Cookie': (0, auth_1.sessionCookie)(token) },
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
functions_1.app.http('auth-activate', {
    methods: ['POST'],
    authLevel: 'anonymous',
    route: 'auth/activate',
    handler,
});
//# sourceMappingURL=auth-activate.js.map