import { TableClient, TableServiceClient } from '@azure/data-tables';

const connectionString = process.env.STORAGE_CONNECTION_STRING!;

export function getTableClient(tableName: string): TableClient {
  return TableClient.fromConnectionString(connectionString, tableName);
}

let tablesReady = false;

export async function ensureTables(): Promise<void> {
  if (tablesReady) return;
  const service = TableServiceClient.fromConnectionString(connectionString);
  const tables = ['Users', 'UsernameIndex', 'Sessions', 'EnrollmentCodes', 'StudentCourses', 'PointEvents', 'Announcements', 'ScheduleItems'];
  for (const table of tables) {
    try {
      await service.createTable(table);
    } catch (e: any) {
      if (e.statusCode !== 409) throw e; // 409 = already exists, ok
    }
  }
  tablesReady = true;
}

export const usersTable          = () => getTableClient('Users');
export const usernameIndexTable  = () => getTableClient('UsernameIndex');
export const sessionsTable       = () => getTableClient('Sessions');
export const codesTable          = () => getTableClient('EnrollmentCodes');
export const studentCoursesTable = () => getTableClient('StudentCourses');
export const pointEventsTable    = () => getTableClient('PointEvents');
