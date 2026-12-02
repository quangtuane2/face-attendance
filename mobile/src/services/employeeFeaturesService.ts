import apiClient from './apiClient';
import {
  KpiScoreItem,
  LeaveRequest,
  MeetingItem,
  ParticipantStatus,
  TaskComment,
  TaskItem,
  WorkdayRow,
} from '../types';

export const workdayService = {
  async getCalendar(from: string, to: string): Promise<WorkdayRow[]> {
    const res = await apiClient.get<WorkdayRow[]>('/api/workdays/calendar', {
      params: { from, to },
    });
    return res.data;
  },

  async getLeaves(): Promise<LeaveRequest[]> {
    const res = await apiClient.get<LeaveRequest[]>('/api/workdays/leaves');
    return res.data;
  },

  async submitLeave(payload: { startDate: string; endDate: string; reason: string }): Promise<LeaveRequest> {
    const res = await apiClient.post<LeaveRequest>('/api/workdays/leaves', payload);
    return res.data;
  },

  async cancelLeave(id: number): Promise<LeaveRequest> {
    const res = await apiClient.post<LeaveRequest>(`/api/workdays/leaves/${id}/cancel`);
    return res.data;
  },
};

export const taskService = {
  async getMyTasks(assigneeId: number): Promise<TaskItem[]> {
    const res = await apiClient.get<TaskItem[]>('/api/tasks', {
      params: { assigneeId },
    });
    return res.data;
  },

  async updateStatus(id: number, status: 'IN_PROGRESS' | 'REVIEW'): Promise<TaskItem> {
    const res = await apiClient.patch<TaskItem>(`/api/tasks/${id}/status`, { status });
    return res.data;
  },

  async updateProgress(id: number, progress: number): Promise<TaskItem> {
    const res = await apiClient.patch<TaskItem>(`/api/tasks/${id}/progress`, { progress });
    return res.data;
  },

  async getComments(id: number): Promise<TaskComment[]> {
    const res = await apiClient.get<TaskComment[]>(`/api/tasks/${id}/comments`);
    return res.data;
  },

  async addComment(id: number, content: string): Promise<TaskComment> {
    const res = await apiClient.post<TaskComment>(`/api/tasks/${id}/comments`, { content });
    return res.data;
  },
};

export const meetingService = {
  async getMyMeetings(employeeId: number): Promise<MeetingItem[]> {
    const res = await apiClient.get<MeetingItem[]>('/api/meetings', {
      params: { employeeId },
    });
    return res.data;
  },

  async updateParticipantStatus(
    meetingId: number,
    employeeId: number,
    status: Exclude<ParticipantStatus, 'INVITED'>,
  ) {
    const res = await apiClient.patch(
      `/api/meetings/${meetingId}/participants/${employeeId}/status`,
      { status },
    );
    return res.data;
  },
};

export const kpiService = {
  async getMyHistory(employeeId: number): Promise<KpiScoreItem[]> {
    const res = await apiClient.get<KpiScoreItem[]>(`/api/kpi/employees/${employeeId}/history`);
    return res.data;
  },
};
