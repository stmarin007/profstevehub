"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashPassword = hashPassword;
exports.verifyPassword = verifyPassword;
exports.generateToken = generateToken;
exports.generateEnrollmentCode = generateEnrollmentCode;
exports.createSession = createSession;
exports.getSessionUser = getSessionUser;
exports.sessionCookie = sessionCookie;
exports.clearSessionCookie = clearSessionCookie;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const uuid_1 = require("uuid");
const db_1 = require("./db");
async function hashPassword(password) {
    return bcryptjs_1.default.hash(password, 12);
}
async function verifyPassword(password, hash) {
    return bcryptjs_1.default.compare(password, hash);
}
function generateToken() {
    return (0, uuid_1.v4)();
}
/** Generates a course enrollment code like CYBR-AB12-CD34 */
function generateEnrollmentCode(prefix) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const rand = (n) => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    return `${prefix}-${rand(4)}-${rand(4)}`;
}
async function createSession(user) {
    const token = generateToken();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days
    const session = {
        partitionKey: 'sessions',
        rowKey: token,
        email: user.email,
        userId: user.userId,
        username: user.username,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        expiresAt,
    };
    await (0, db_1.sessionsTable)().createEntity(session);
    return token;
}
async function getSessionUser(req) {
    const cookieHeader = req.headers.get('cookie') ?? '';
    const match = cookieHeader.match(/session=([^;]+)/);
    if (!match)
        return null;
    const token = match[1];
    try {
        const session = await (0, db_1.sessionsTable)().getEntity('sessions', token);
        if (new Date(session.expiresAt) < new Date()) {
            await (0, db_1.sessionsTable)().deleteEntity('sessions', token).catch(() => { });
            return null;
        }
        return {
            email: session.email,
            userId: session.userId,
            username: session.username,
            firstName: session.firstName,
            lastName: session.lastName,
            role: session.role,
        };
    }
    catch {
        return null;
    }
}
const COOKIE_BASE = 'HttpOnly; Secure; SameSite=Strict; Path=/';
function sessionCookie(token) {
    return `session=${token}; ${COOKIE_BASE}; Max-Age=${30 * 24 * 60 * 60}`;
}
function clearSessionCookie() {
    return `session=; ${COOKIE_BASE}; Max-Age=0`;
}
//# sourceMappingURL=auth.js.map