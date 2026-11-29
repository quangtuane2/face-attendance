import apiClient, { getToken } from './apiClient';
import { API_BASE_URL } from '../config/api';
import { AttendanceLog, AttendanceResult, Employee } from '../types';

export const attendanceService = {
  /**
   * Chấm công mobile bằng khuôn mặt và GPS; endpoint yêu cầu JWT.
   */
  async checkIn(imageUri: string, latitude: number, longitude: number): Promise<AttendanceResult> {
    const formData = new FormData();
    formData.append('image', {
      uri: imageUri,
      name: 'checkin.jpg',
      type: 'image/jpeg',
    } as any);
    formData.append('latitude', String(latitude));
    formData.append('longitude', String(longitude));

    const token = await getToken();
    const res = await fetch(`${API_BASE_URL}/api/attendance/mobile-check-in`, {
      method: 'POST',
      body: formData,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    const responseBody = await res.text();
    let data: any = {};
    try {
      data = responseBody ? JSON.parse(responseBody) : {};
    } catch {
      // Dùng thông báo HTTP bên dưới nếu server không trả JSON.
    }
    if (!res.ok) {
      throw new Error(data?.message || data?.detail || `Server lỗi: ${res.status}`);
    }
    return data;
  },

  /**
   * Lấy lịch sử chấm công của nhân viên (cần JWT)
   */
  async getLogs(employeeId: number): Promise<AttendanceLog[]> {
    const from = new Date();
    from.setDate(from.getDate() - 30);
    const res = await apiClient.get<AttendanceLog[]>('/api/attendance/logs', {
      params: {
        employeeId,
        from: from.toISOString(),
        to: new Date().toISOString(),
      },
    });
    return res.data;
  },
};

export const employeeService = {
  async getById(id: number): Promise<Employee> {
    const res = await apiClient.get<Employee>(`/api/employees/${id}`);
    return res.data;
  },
};
