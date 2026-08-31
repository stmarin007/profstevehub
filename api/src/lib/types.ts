export interface User {
  partitionKey: string; // "users"
  rowKey: string;       // email (lowercase)
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  passwordHash: string;
  role: 'student' | 'instructor';
  createdAt: string;
  mustChangePassword?: boolean;
}

export interface UsernameIndex {
  partitionKey: string; // "usernames"
  rowKey: string;       // username (lowercase)
  email: string;
}

export interface Session {
  partitionKey: string; // "sessions"
  rowKey: string;       // token UUID
  email: string;
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  role: string;
  expiresAt: string;
  mustChangePassword?: boolean;
}

export interface EnrollmentCode {
  partitionKey: string; // "codes"
  rowKey: string;       // the code string e.g. CYBR-AB12-CD34
  courseId: string;
  courseName: string;
  createdBy: string;    // instructor email
  used: boolean;
  usedBy?: string;      // student email
  expiresAt: string;
  createdAt: string;
}

export interface StudentCourse {
  partitionKey: string; // student email
  rowKey: string;       // courseId
  courseName: string;
  enrolledAt: string;
}

export interface PublicUser {
  email: string;
  userId: string;
  username: string;
  firstName: string;
  lastName: string;
  role: 'student' | 'instructor';
  mustChangePassword?: boolean;
}
