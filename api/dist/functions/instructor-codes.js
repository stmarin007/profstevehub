"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const functions_1 = require("@azure/functions");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
const COURSES = {
    'sec-cy1-f26': 'CYBR 4310 — Penetration Testing',
    'sec-ns1-f26': 'ITSY 2301 — Firewalls and Network Security',
};
const COURSE_PREFIXES = {
    'sec-cy1-f26': 'CYBR',
    'sec-ns1-f26': 'ITSY',
};
async function handler(req, _ctx) {
    await (0, db_1.ensureTables)();
    const user = await (0, auth_1.getSessionUser)(req);
    if (!user || user.role !== 'instructor') {
        return { status: 403, jsonBody: { error: 'Instructor access required' } };
    }
    // GET — list all codes this instructor created
    if (req.method === 'GET') {
        const codes = [];
        for await (const entity of (0, db_1.codesTable)().listEntities({
            queryOptions: { filter: `PartitionKey eq 'codes' and createdBy eq '${user.email}'` },
        })) {
            codes.push(entity);
        }
        codes.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return { status: 200, jsonBody: codes };
    }
    // POST — generate a new code
    if (req.method === 'POST') {
        const body = await req.json();
        const { courseId } = body;
        if (!courseId || !COURSES[courseId]) {
            return { status: 400, jsonBody: { error: 'Invalid course ID' } };
        }
        const code = (0, auth_1.generateEnrollmentCode)(COURSE_PREFIXES[courseId]);
        const now = new Date();
        const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const enrollmentCode = {
            partitionKey: 'codes',
            rowKey: code,
            courseId,
            courseName: COURSES[courseId],
            createdBy: user.email,
            used: false,
            expiresAt,
            createdAt: now.toISOString(),
        };
        await (0, db_1.codesTable)().createEntity(enrollmentCode);
        return { status: 201, jsonBody: enrollmentCode };
    }
    return { status: 405, jsonBody: { error: 'Method not allowed' } };
}
functions_1.app.http('instructor-codes', {
    methods: ['GET', 'POST'],
    authLevel: 'anonymous',
    route: 'instructor/codes',
    handler,
});
//# sourceMappingURL=instructor-codes.js.map