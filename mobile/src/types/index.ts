//  AUTH
export type UserRole = 'ADMIN' | 'TRUONG_PHONG' | 'PHO_PHONG' | 'CHUYEN_VIEN';

export interface LoginRequest {
  username: string;
  password: string;
}

export interface JwtResponse {
  token: string;
  username: string;
  fullName?: string;
  role: UserRole;
  employeeId?: number;
}

//  EMPLOYEE
export interface Department {
  id: number;
  name: string;
}

export interface Shift {
  id: number;
  name: string;
  checkInTime: string;
  checkOutTime: string;
  lateToleranceMinutes?: number;
}

export interface Employee {
  id: number;
  employeeCode: string;
  fullName: string;
  email?: string;
  phone?: string;
  department?: Department;
  shift?: Shift;
  active: boolean;
  faceEnrolled: boolean;
}

//  ATTENDANCE
export interface AttendanceResult {
  success: boolean;
  message: string;
  checkType?: 'IN' | 'OUT';
  status?: 'ON_TIME' | 'LATE' | 'EARLY_LEAVE';
  checkTime?: string;
  employee?: {
    fullName: string;
    department: string;
    employeeCode: string;
  };
  confidence?: number;
}

export interface AttendanceLog {
  id: number;
  checkType: 'IN' | 'OUT';
  checkTime: string;
  status: 'ON_TIME' | 'LATE' | 'EARLY_LEAVE';
  confidenceScore?: number;
  employee?: Employee;
}

//  WORKDAYS & LEAVES
export interface WorkdayDay {
  date: string;
  status: string;
  checkIn?: string | null;
  checkOut?: string | null;
  late: boolean;
  earlyLeave: boolean;
  lateDeparture: boolean;
  reason?: string | null;
  source?: string | null;
}

export interface WorkdayRow {
  employeeId: number;
  employeeCode: string;
  fullName: string;
  department: string;
  shift: string;
  days: WorkdayDay[];
}

export interface LeaveRequest {
  id: number;
  employee?: Employee;
  startDate: string;
  endDate: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewedBy?: string | null;
  reviewNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

//  TASKS
export type TaskStatus = 'NEW' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CANCELLED' | 'OVERDUE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface TaskItem {
  id: number;
  title: string;
  description?: string | null;
  taskType: 'TASK' | 'PROJECT' | 'SUBTASK';
  priority: TaskPriority;
  status: TaskStatus;
  creator?: Employee;
  assignee?: Employee | null;
  department?: Department | null;
  startDate?: string | null;
  dueDate?: string | null;
  completedAt?: string | null;
  progress: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface TaskComment {
  id: number;
  content: string;
  author?: Employee;
  createdAt: string;
}

//  MEETINGS
export type ParticipantStatus = 'INVITED' | 'ACCEPTED' | 'DECLINED' | 'ATTENDED';
export type MeetingStatus = 'SCHEDULED' | 'ONGOING' | 'ENDED' | 'CANCELLED';

export interface MeetingParticipant {
  id: number;
  employee?: Employee;
  status: ParticipantStatus;
  joinedAt?: string | null;
}

export interface MeetingItem {
  id: number;
  title: string;
  description?: string | null;
  organizer?: Employee;
  roomCode?: string;
  scheduledAt: string;
  durationMinutes?: number;
  status: MeetingStatus;
  meetingNotes?: string | null;
  participants?: MeetingParticipant[];
}

//  KPI
export interface KpiPeriod {
  id: number;
  name: string;
  periodType: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
  startDate: string;
  endDate: string;
  status: 'OPEN' | 'EVALUATING' | 'CLOSED';
}

export interface KpiScoreItem {
  id: number;
  period?: KpiPeriod;
  attendanceScore?: number | null;
  taskScore?: number | null;
  totalScore?: number | null;
  rank?: 'EXCELLENT' | 'GOOD' | 'AVERAGE' | 'POOR' | null;
  calculatedAt?: string | null;
}
