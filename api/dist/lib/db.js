"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.studentCoursesTable = exports.codesTable = exports.sessionsTable = exports.usernameIndexTable = exports.usersTable = void 0;
exports.ensureTables = ensureTables;
const data_tables_1 = require("@azure/data-tables");
const connectionString = process.env.STORAGE_CONNECTION_STRING;
function getClient(tableName) {
    return data_tables_1.TableClient.fromConnectionString(connectionString, tableName);
}
let tablesReady = false;
async function ensureTables() {
    if (tablesReady)
        return;
    const service = data_tables_1.TableServiceClient.fromConnectionString(connectionString);
    const tables = ['Users', 'UsernameIndex', 'Sessions', 'EnrollmentCodes', 'StudentCourses'];
    for (const table of tables) {
        try {
            await service.createTable(table);
        }
        catch (e) {
            if (e.statusCode !== 409)
                throw e; // 409 = already exists, ok
        }
    }
    tablesReady = true;
}
const usersTable = () => getClient('Users');
exports.usersTable = usersTable;
const usernameIndexTable = () => getClient('UsernameIndex');
exports.usernameIndexTable = usernameIndexTable;
const sessionsTable = () => getClient('Sessions');
exports.sessionsTable = sessionsTable;
const codesTable = () => getClient('EnrollmentCodes');
exports.codesTable = codesTable;
const studentCoursesTable = () => getClient('StudentCourses');
exports.studentCoursesTable = studentCoursesTable;
//# sourceMappingURL=db.js.map