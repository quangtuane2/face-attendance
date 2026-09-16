
// API service — axios instance + typed calls
import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
})

// Gắn JWT token vào mỗi request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Redirect về login nếu 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 || err.response?.status === 403) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

//  Auth 
export const authApi = {
  login: (username: string, password: string) =>
    api.post<{ token: string; username: string; fullName: string; role: string }>(
      '/auth/login', { username, password }
    ),
}

// Employees 
export const employeeApi = {
  getAll: (params?: { departmentId?: number; shiftId?: number }) =>
    api.get('/employees', { params }),
  getById: (id: number) => api.get(`/employees/${id}`),
  getNextCode: () => api.get<{ code: string }>('/employees/next-code'),
  create: (data: any) => api.post('/employees', data),
  update: (id: number, data: any) => api.put(`/employees/${id}`, data),
  delete: (id: number) => api.delete(`/employees/${id}`),
  enrollFace: (id: number, imageFile: File) => {
    const form = new FormData()
    form.append('image', imageFile)
    return api.post(`/employees/${id}/enroll`, form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
  enrollFaceBlob: (id: number, blob: Blob) => {
    const form = new FormData()
    form.append('image', blob, 'face.jpg')
    return api.post(`/employees/${id}/enroll`, form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
}

// Departments 
export const departmentApi = {
  getAll: () => api.get('/departments'),
  getTree: () => api.get('/departments/tree'),
  create: (data: any) => api.post('/departments', data),
  update: (id: number, data: any) => api.put(`/departments/${id}`, data),
  delete: (id: number) => api.delete(`/departments/${id}`),
}

//  Shifts 
export const shiftApi = {
  getAll: () => api.get('/shifts'),
  create: (data: any) => api.post('/shifts', data),
  update: (id: number, data: any) => api.put(`/shifts/${id}`, data),
  delete: (id: number) => api.delete(`/shifts/${id}`),
}

// Attendance
export const attendanceApi = {
  checkIn: (imageBlob: Blob) => {
    const form = new FormData()
    form.append('image', imageBlob, 'frame.jpg')
    return api.post('/attendance/check-in', form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
  getLogs: (params?: { employeeId?: number; from?: string; to?: string }) =>
    api.get('/attendance/logs', { params }),
  getDashboardStats: () => api.get<{
    totalEmployees: number
    presentOnTime: number
    presentLate: number
    absent: number
  }>('/attendance/dashboard/stats'),
  getWeeklyStats: () => api.get<Array<{
    date: string
    day: string
    onTime: number
    late: number
    total: number
  }>>('/attendance/dashboard/weekly'),
  getRecentLogs: (limit = 8) => api.get<any[]>(`/attendance/dashboard/recent?limit=${limit}`),
  exportCsv: (params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams()
    if (params?.from) q.append('from', params.from + 'T00:00:00')
    if (params?.to) q.append('to', params.to + 'T23:59:59')
    return api.get(`/attendance/export/csv?${q}`, { responseType: 'blob' })
  },
}

// Tasks
export const taskApi = {
  getAll: (params?: {
    status?: string; priority?: string;
    assigneeId?: number; departmentId?: number; creatorId?: number
  }) => api.get('/tasks', { params }),

  getById:  (id: number) => api.get(`/tasks/${id}`),
  create:   (data: any)  => api.post('/tasks', data),
  update:   (id: number, data: any) => api.put(`/tasks/${id}`, data),
  delete:   (id: number) => api.delete(`/tasks/${id}`),

  updateStatus:   (id: number, status: string) =>
    api.patch(`/tasks/${id}/status`, { status }),
  updateProgress: (id: number, progress: number) =>
    api.patch(`/tasks/${id}/progress`, { progress }),

  getStats: () => api.get<{
    total: number; new: number; inProgress: number;
    review: number; done: number; overdue: number
  }>('/tasks/stats'),

  getComments:   (taskId: number) => api.get(`/tasks/${taskId}/comments`),
  addComment:    (taskId: number, authorId: number, content: string) =>
    api.post(`/tasks/${taskId}/comments`, { authorId, content }),
  deleteComment: (taskId: number, commentId: number) =>
    api.delete(`/tasks/${taskId}/comments/${commentId}`),
}

// Users (quản lý tài khoản)
export const userApi = {
  getAll: () => api.get('/users'),
  create: (data: any) => api.post('/users', data),
  update: (id: number, data: any) => api.put(`/users/${id}`, data),
  delete: (id: number) => api.delete(`/users/${id}`),
  toggle: (id: number) => api.patch(`/users/${id}/toggle`, {}),
  createForEmployee: (employeeId: number, username: string, password: string) =>
    api.post(`/users/create-for-employee/${employeeId}`, { username, password }),
}

// Meetings (cuộc họp)
export const meetingApi = {
  getAll: (params?: { employeeId?: number; status?: string }) =>
    api.get('/meetings', { params }),
  getUpcoming: () => api.get('/meetings/upcoming'),
  getById: (id: number) => api.get(`/meetings/${id}`),
  create: (data: any) => api.post('/meetings', data),
  update: (id: number, data: any) => api.put(`/meetings/${id}`, data),
  delete: (id: number) => api.delete(`/meetings/${id}`),
  updateStatus: (id: number, status: string) =>
    api.patch(`/meetings/${id}/status`, { status }),
  updateNotes: (id: number, notes: string) =>
    api.patch(`/meetings/${id}/notes`, { notes }),

  // Participants
  getParticipants: (id: number) => api.get(`/meetings/${id}/participants`),
  addParticipant: (id: number, employeeId: number) =>
    api.post(`/meetings/${id}/participants`, { employeeId }),
  updateParticipantStatus: (meetingId: number, empId: number, status: string) =>
    api.patch(`/meetings/${meetingId}/participants/${empId}/status`, { status }),
  removeParticipant: (meetingId: number, empId: number) =>
    api.delete(`/meetings/${meetingId}/participants/${empId}`),
}

// KPI
export const kpiApi = {
  // Periods
  getPeriods: () => api.get('/kpi/periods'),
  createPeriod: (data: any) => api.post('/kpi/periods', data),
  updatePeriodStatus: (id: number, status: string) =>
    api.patch(`/kpi/periods/${id}/status`, { status }),
  deletePeriod: (id: number) => api.delete(`/kpi/periods/${id}`),

  // Scores
  getScores: (periodId: number) => api.get(`/kpi/periods/${periodId}/scores`),
  getMyScore: (periodId: number, employeeId: number) =>
    api.get(`/kpi/periods/${periodId}/scores/${employeeId}`),
  getHistory: (employeeId: number) => api.get(`/kpi/employees/${employeeId}/history`),
  calculateAll: (periodId: number) => api.post(`/kpi/periods/${periodId}/calculate`),
  setManagerScore: (periodId: number, employeeId: number, managerScore: number) =>
    api.patch(`/kpi/periods/${periodId}/manager-score`, { employeeId, managerScore }),

  // Peer Reviews
  getPeerReviews: (periodId: number, revieweeId?: number) =>
    api.get(`/kpi/periods/${periodId}/peer-reviews`, { params: revieweeId ? { revieweeId } : {} }),
  getMyReviews: (periodId: number, reviewerId: number) =>
    api.get(`/kpi/periods/${periodId}/peer-reviews/by-reviewer/${reviewerId}`),
  submitPeerReview: (periodId: number, data: any) =>
    api.post(`/kpi/periods/${periodId}/peer-reviews`, data),
}

// AI Chat – gọi trực tiếp Python FastAPI (port 8000)
const aiAxios = axios.create({
  baseURL: 'http://localhost:8000',
  timeout: 30000,
})

export const aiApi = {
  chat: (sessionId: string, message: string, userRole?: string, context?: string) =>
    aiAxios.post('/chat', { session_id: sessionId, message, user_role: userRole, context }),
  clearChat: (sessionId: string) =>
    aiAxios.delete(`/chat/${sessionId}`),
  summarizeMeeting: (meetingTitle: string, notes: string) =>
    aiAxios.post('/meetings/summarize', { meeting_title: meetingTitle, notes }),
}

// Báo cáo (Reports) - Xuất file PDF / Excel
export const reportApi = {
  exportAttendanceExcel: () =>
    api.get('/reports/attendance/excel', { responseType: 'blob' }),
  exportTasksExcel: (departmentId?: number) =>
    api.get('/reports/tasks/excel', { params: { departmentId }, responseType: 'blob' }),
  exportKpiPdf: (periodId: number) =>
    api.get(`/reports/kpi/${periodId}/pdf`, { responseType: 'blob' }),
  exportMeetingPdf: (meetingId: number) =>
    api.get(`/reports/meetings/${meetingId}/pdf`, { responseType: 'blob' }),
}

// Tiện ích tải file
export const downloadBlob = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.URL.revokeObjectURL(url)
}
