"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const functions_1 = require("@azure/functions");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
async function handler(req, _ctx) {
    const user = await (0, auth_1.getSessionUser)(req);
    if (!user)
        return { status: 401, jsonBody: { error: 'Not authenticated' } };
    const courses = [];
    for await (const entity of (0, db_1.studentCoursesTable)().listEntities({
        queryOptions: { filter: `PartitionKey eq '${user.email}'` },
    })) {
        courses.push(entity);
    }
    return {
        status: 200,
        jsonBody: courses.map((c) => ({
            courseId: c.rowKey,
            courseName: c.courseName,
            enrolledAt: c.enrolledAt,
        })),
    };
}
functions_1.app.http('student-courses', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'student/courses',
    handler,
});
//# sourceMappingURL=student-courses.js.map