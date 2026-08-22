"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const functions_1 = require("@azure/functions");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
async function handler(req, _ctx) {
    const user = await (0, auth_1.getSessionUser)(req);
    if (!user || user.role !== 'instructor') {
        return { status: 403, jsonBody: { error: 'Instructor access required' } };
    }
    const courseId = new URL(req.url).searchParams.get('courseId') ?? undefined;
    const enrollments = [];
    for await (const entity of (0, db_1.studentCoursesTable)().listEntities({
        queryOptions: courseId ? { filter: `RowKey eq '${courseId}'` } : undefined,
    })) {
        enrollments.push(entity);
    }
    const students = await Promise.all(enrollments.map(async (e) => {
        try {
            const u = await (0, db_1.usersTable)().getEntity('users', e.partitionKey);
            return {
                email: u.rowKey,
                username: u.username,
                firstName: u.firstName,
                lastName: u.lastName,
                courseId: e.rowKey,
                courseName: e.courseName,
                enrolledAt: e.enrolledAt,
            };
        }
        catch {
            return null;
        }
    }));
    return { status: 200, jsonBody: students.filter(Boolean) };
}
functions_1.app.http('instructor-students', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'instructor/students',
    handler,
});
//# sourceMappingURL=instructor-students.js.map