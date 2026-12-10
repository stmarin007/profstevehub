/**
 * Enrollment status helpers (ADDITIVE).
 * A StudentCourses row may carry  status: 'dropped', droppedAt, lastAttendanceDate, droppedBy.
 * Dropped students keep READ-ONLY access to the course but are excluded from every roster,
 * count, average and headcount, and cannot submit anything (see lib/archive.ts guard).
 */
import { studentCoursesTable } from './db';

export const isDroppedEnrollment = (e: any): boolean => e?.status === 'dropped';

export async function getEnrollment(email: string, courseId: string): Promise<any | null> {
  try { return await studentCoursesTable().getEntity<any>(email, courseId); } catch { return null; }
}

/** Enrolled AND not dropped. */
export async function isActiveEnrollment(email: string, courseId: string): Promise<boolean> {
  const e = await getEnrollment(email, courseId);
  return !!e && !isDroppedEnrollment(e);
}
