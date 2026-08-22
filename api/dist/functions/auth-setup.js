"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * ONE-TIME instructor account setup endpoint.
 * Call this ONCE to create Prof. Steve Marin's instructor account.
 * After one instructor account exists, this endpoint returns 403.
 *
 * POST /api/auth/setup
 * Body: { secret, firstName, lastName, username, email, password }
 * The secret must match the SETUP_SECRET env var (defaults to SESSION_SECRET).
 */
const functions_1 = require("@azure/functions");
const uuid_1 = require("uuid");
const db_1 = require("../lib/db");
const auth_1 = require("../lib/auth");
async function handler(req, _ctx) {
    await (0, db_1.ensureTables)();
    const body = await req.json();
    const { secret, firstName, lastName, username, email, password } = body;
    // Verify setup secret
    const expected = process.env.SETUP_SECRET ?? process.env.SESSION_SECRET;
    if (!secret || secret !== expected) {
        return { status: 403, jsonBody: { error: 'Invalid setup secret' } };
    }
    if (!firstName || !lastName || !username || !email || !password) {
        return { status: 400, jsonBody: { error: 'All fields are required' } };
    }
    // Check if any instructor already exists
    const client = (0, db_1.usersTable)();
    for await (const entity of client.listEntities({ queryOptions: { filter: "role eq 'instructor'" } })) {
        return { status: 403, jsonBody: { error: 'Instructor account already exists. Setup can only run once.' } };
    }
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedUsername = username.toLowerCase().trim();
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
        role: 'instructor',
        createdAt: new Date().toISOString(),
    };
    await (0, db_1.usersTable)().createEntity(newUser);
    const usernameIndex = {
        partitionKey: 'usernames',
        rowKey: normalizedUsername,
        email: normalizedEmail,
    };
    await (0, db_1.usernameIndexTable)().createEntity(usernameIndex);
    const publicUser = {
        email: normalizedEmail,
        userId,
        username: normalizedUsername,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        role: 'instructor',
    };
    const token = await (0, auth_1.createSession)(publicUser);
    return {
        status: 201,
        headers: { 'Set-Cookie': (0, auth_1.sessionCookie)(token) },
        jsonBody: { message: 'Instructor account created successfully', ...publicUser },
    };
}
functions_1.app.http('auth-setup', {
    methods: ['POST'],
    authLevel: 'anonymous',
    route: 'auth/setup',
    handler,
});
//# sourceMappingURL=auth-setup.js.map