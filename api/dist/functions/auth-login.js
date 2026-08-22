"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const functions_1 = require("@azure/functions");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
async function handler(req, _ctx) {
    await (0, db_1.ensureTables)();
    const body = await req.json();
    const { email, password } = body;
    if (!email || !password) {
        return { status: 400, jsonBody: { error: 'Email and password are required' } };
    }
    let user;
    try {
        user = await (0, db_1.usersTable)().getEntity('users', email.toLowerCase().trim());
    }
    catch {
        return { status: 401, jsonBody: { error: 'Invalid email or password' } };
    }
    const valid = await (0, auth_1.verifyPassword)(password, user.passwordHash);
    if (!valid) {
        return { status: 401, jsonBody: { error: 'Invalid email or password' } };
    }
    const token = await (0, auth_1.createSession)({
        email: user.rowKey,
        userId: user.userId,
        username: user.username,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
    });
    return {
        status: 200,
        headers: { 'Set-Cookie': (0, auth_1.sessionCookie)(token) },
        jsonBody: {
            email: user.rowKey,
            userId: user.userId,
            username: user.username,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
        },
    };
}
functions_1.app.http('auth-login', {
    methods: ['POST'],
    authLevel: 'anonymous',
    route: 'auth/login',
    handler,
});
//# sourceMappingURL=auth-login.js.map