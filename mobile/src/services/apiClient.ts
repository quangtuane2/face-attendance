import { create } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { API_BASE_URL, API_TIMEOUT } from '../config/api';

const TOKEN_KEY = 'jwt_token';
const USER_KEY = 'user_info';

//  Axios instance
const apiClient = create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT,
  headers: { 'Content-Type': 'application/json' },
});

// Tự động đính kèm JWT vào mọi request (trừ login)
apiClient.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

//  Token helpers
export const saveToken = (token: string) =>
  SecureStore.setItemAsync(TOKEN_KEY, token);

export const getToken = () => SecureStore.getItemAsync(TOKEN_KEY);

export const removeToken = () => SecureStore.deleteItemAsync(TOKEN_KEY);

export const saveUser = (user: object) =>
  SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));

export const getUser = async () => {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  return raw ? JSON.parse(raw) : null;
};

export const removeUser = () => SecureStore.deleteItemAsync(USER_KEY);

/** Trích xuất thông báo lỗi dễ hiểu từ response Axios hoặc Error. */
export function getErrorMessage(err: any, fallback = 'Đã xảy ra lỗi. Thử lại sau.'): string {
  const data = err?.response?.data;
  if (typeof data === 'string' && data.trim()) return data;
  if (data?.message) return data.message;
  if (data?.error) return data.error;
  if (err?.message?.toLowerCase().includes('network')) {
    return 'Không kết nối được server. Kiểm tra mạng hoặc backend.';
  }
  return err?.message || fallback;
}

export default apiClient;
