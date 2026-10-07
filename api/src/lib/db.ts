import { TableClient, TableServiceClient } from '@azure/data-tables';
import { BlobServiceClient, ContainerClient } from '@azure/storage-blob';

const connectionString = process.env.STORAGE_CONNECTION_STRING!;

export function getTableClient(tableName: string): TableClient {
  return TableClient.fromConnectionString(connectionString, tableName);
}

let tablesReady = false;

export async function ensureTables(): Promise<void> {
  if (tablesReady) return;
  const service = TableServiceClient.fromConnectionString(connectionString);
  const tables = [
    'Users', 'UsernameIndex', 'Sessions', 'EnrollmentCodes',
    'StudentCourses', 'PointEvents', 'Announcements', 'ScheduleItems',
    'Rubrics', 'StudentGrades', 'Quizzes', 'QuizSubmissions',
    'Assignments', 'AssignmentSubmissions',
    'Resources', 'LearnCards', 'LiveMessages', 'MessageDismissals', 'UserHeartbeats',
    'LabPods', 'PodAssignments',
    'LabTemplates', 'LabPodsV2', 'LabAssignmentsV2', 'LabAssignmentAudit', 'LabImportRuns',
    // Final Project feature (additive)
    'FinalProjectConfigs', 'FinalProjectTemplates', 'FinalProjectGroups',
    'FinalProjectEvaluations', 'FinalProjectImportRuns',
    // Final Project presentation slot booking (additive)
    'FinalProjectPresentationSlots',
  ];
  for (const table of tables) {
    try { await service.createTable(table); }
    catch (e: any) { if (e.statusCode !== 409) throw e; }
  }
  tablesReady = true;
}

export function quizImagesContainer(): ContainerClient {
  const blobService = BlobServiceClient.fromConnectionString(connectionString);
  return blobService.getContainerClient('quiz-images');
}

export function assignmentFilesContainer(): ContainerClient {
  const blobService = BlobServiceClient.fromConnectionString(connectionString);
  return blobService.getContainerClient('assignment-files');
}

export const usersTable                = () => getTableClient('Users');
export const usernameIndexTable        = () => getTableClient('UsernameIndex');
export const sessionsTable             = () => getTableClient('Sessions');
export const codesTable                = () => getTableClient('EnrollmentCodes');
export const studentCoursesTable       = () => getTableClient('StudentCourses');
export const pointEventsTable          = () => getTableClient('PointEvents');
export const announcementsTable        = () => getTableClient('Announcements');
export const scheduleItemsTable        = () => getTableClient('ScheduleItems');
export const rubricsTable              = () => getTableClient('Rubrics');
export const studentGradesTable        = () => getTableClient('StudentGrades');
export const quizzesTable              = () => getTableClient('Quizzes');
export const quizSubmissionsTable      = () => getTableClient('QuizSubmissions');
export const assignmentsTable          = () => getTableClient('Assignments');
export const assignmentSubmissionsTable= () => getTableClient('AssignmentSubmissions');
export const resourcesTable            = () => getTableClient('Resources');
export const learnCardsTable           = () => getTableClient('LearnCards');
export const liveMessagesTable         = () => getTableClient('LiveMessages');
export const messageDismissalsTable    = () => getTableClient('MessageDismissals');
export const userHeartbeatsTable       = () => getTableClient('UserHeartbeats');
export const labPodsTable              = () => getTableClient('LabPods');
export const podAssignmentsTable       = () => getTableClient('PodAssignments');
export const labTemplatesTable         = () => getTableClient('LabTemplates');
export const labPodsV2Table            = () => getTableClient('LabPodsV2');
export const labAssignmentsV2Table     = () => getTableClient('LabAssignmentsV2');
export const labAssignmentAuditTable   = () => getTableClient('LabAssignmentAudit');
export const labImportRunsTable        = () => getTableClient('LabImportRuns');

// ── Final Project feature ──────────────────────────────────────────────────────
export const finalProjectConfigsTable      = () => getTableClient('FinalProjectConfigs');
export const finalProjectTemplatesTable    = () => getTableClient('FinalProjectTemplates');
export const finalProjectGroupsTable       = () => getTableClient('FinalProjectGroups');
export const finalProjectEvaluationsTable  = () => getTableClient('FinalProjectEvaluations');
export const finalProjectImportRunsTable   = () => getTableClient('FinalProjectImportRuns');
export const finalProjectPresentationSlotsTable = () => getTableClient('FinalProjectPresentationSlots');
