"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const functions_1 = require("@azure/functions");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
async function handler(req, _ctx) {
    const cookieHeader = req.headers.get('cookie') ?? '';
    const match = cookieHeader.match(/session=([^;]+)/);
    if (match) {
        await (0, db_1.sessionsTable)().deleteEntity('sessions', match[1]).catch(() => { });
    }
    return {
        status: 200,
        headers: { 'Set-Cookie': (0, auth_1.clearSessionCookie)() },
        jsonBody: { success: true },
    };
}
functions_1.app.http('auth-logout', {
    methods: ['POST'],
    authLevel: 'anonymous',
    route: 'auth/logout',
    handler,
});
//# sourceMappingURL=auth-logout.js.map