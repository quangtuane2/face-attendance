//  AUTH
export interface LoginRequest {
  username: string;
  password: string;
}

export interface JwtResponse {
  token: string;
  username: string;
  role: 'ADMIN' | 'TRUONG_PHONG' | 'CHUYEN_VIEN';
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
  startTime: string;
  endTime: string;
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
