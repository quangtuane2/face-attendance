import apiClient, { saveToken, saveUser, removeToken, removeUser } from './apiClient';
import { JwtResponse, LoginRequest } from '../types';

export const authService = {
  async login(data: LoginRequest): Promise<JwtResponse> {
    const res = await apiClient.post<JwtResponse>('/api/auth/login', data);
    const user = res.data;
    await saveToken(user.token);
    await saveUser({ username: user.username, role: user.role, employeeId: user.employeeId });
    return user;
  },

  async logout() {
    await removeToken();
    await removeUser();
  },
};
