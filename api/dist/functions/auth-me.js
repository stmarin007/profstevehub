"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const functions_1 = require("@azure/functions");
const auth_1 = require("../lib/auth");
async function handler(req, _ctx) {
    const user = await (0, auth_1.getSessionUser)(req);
    if (!user)
        return { status: 401, jsonBody: { error: 'Not authenticated' } };
    return { status: 200, jsonBody: user };
}
functions_1.app.http('auth-me', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'auth/me',
    handler,
});
//# sourceMappingURL=auth-me.js.map