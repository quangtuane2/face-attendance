import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, Alert, ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { getUser } from '../services/apiClient';
import { authService } from '../services/authService';
import { employeeService } from '../services/attendanceService';
import { Employee } from '../types';

function InfoRow({ label, value }: { label: string; value?: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value || '—'}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const u = await getUser();
        setUser(u);
        if (u?.employeeId) {
          const emp = await employeeService.getById(u.employeeId);
          setEmployee(emp);
        }
      } catch {
        // lỗi không quan trọng với màn profile
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleLogout = () => {
    Alert.alert('Đăng xuất', 'Bạn có chắc muốn đăng xuất?', [
      { text: 'Huỷ', style: 'cancel' },
      {
        text: 'Đăng xuất',
        style: 'destructive',
        onPress: async () => {
          await authService.logout();
          router.replace('/login');
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  const roleLabel: Record<string, string> = {
    ADMIN: '👑 Quản trị viên',
    TRUONG_PHONG: '🏢 Trưởng phòng',
    PHO_PHONG: '🏢 Phó phòng',
    CHUYEN_VIEN: '👷 Chuyên viên',
  };

  const formatShiftTime = (t?: string) => (t ? t.slice(0, 5) : '--:--');

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      {/* Avatar */}
      <View style={styles.avatarSection}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {employee?.fullName?.charAt(0)?.toUpperCase() || user?.username?.charAt(0)?.toUpperCase() || '?'}
          </Text>
        </View>
        <Text style={styles.name}>{employee?.fullName || user?.username}</Text>
        <Text style={styles.role}>{roleLabel[user?.role] || user?.role}</Text>
        {employee?.faceEnrolled ? (
          <View style={styles.faceBadge}>
            <Text style={styles.faceBadgeText}>✅ Đã đăng ký khuôn mặt</Text>
          </View>
        ) : (
          <View style={[styles.faceBadge, { backgroundColor: '#7f1d1d' }]}>
            <Text style={[styles.faceBadgeText, { color: '#fca5a5' }]}>⚠️ Chưa đăng ký khuôn mặt</Text>
          </View>
        )}
      </View>

      {/* Tiện ích cá nhân */}
      <View style={styles.quickRow}>
        <TouchableOpacity
          style={styles.quickCard}
          onPress={() => router.push('/meetings')}
          activeOpacity={0.85}
        >
          <Text style={styles.quickIcon}>📅</Text>
          <Text style={styles.quickTitle}>Lịch họp</Text>
          <Text style={styles.quickSub}>Xem & xác nhận</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.quickCard}
          onPress={() => router.push('/kpi')}
          activeOpacity={0.85}
        >
          <Text style={styles.quickIcon}>📊</Text>
          <Text style={styles.quickTitle}>Điểm KPI</Text>
          <Text style={styles.quickSub}>Kết quả theo kỳ</Text>
        </TouchableOpacity>
      </View>

      {/* Thông tin nhân viên */}
      {employee && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Thông tin nhân viên</Text>
          <InfoRow label="Mã NV" value={employee.employeeCode} />
          <InfoRow label="Họ tên" value={employee.fullName} />
          <InfoRow label="Email" value={employee.email} />
          <InfoRow label="Số điện thoại" value={employee.phone} />
          <InfoRow label="Phòng ban" value={employee.department?.name} />
          <InfoRow
            label="Ca làm việc"
            value={
              employee.shift
                ? `${employee.shift.name} (${formatShiftTime(employee.shift.checkInTime)} – ${formatShiftTime(employee.shift.checkOutTime)})`
                : undefined
            }
          />
          <InfoRow label="Trạng thái" value={employee.active ? '🟢 Đang làm việc' : '🔴 Nghỉ việc'} />
        </View>
      )}

      {/* Thông tin tài khoản */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Tài khoản</Text>
        <InfoRow label="Tên đăng nhập" value={user?.username} />
        <InfoRow label="Vai trò" value={roleLabel[user?.role] || user?.role} />
      </View>

      {/* Nút đăng xuất */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
        <Text style={styles.logoutText}>🚪 Đăng xuất</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', padding: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' },
  avatarSection: { alignItems: 'center', marginBottom: 24, marginTop: 8 },
  avatar: {
    width: 88, height: 88, borderRadius: 44,
    backgroundColor: '#6366f1', justifyContent: 'center', alignItems: 'center',
    marginBottom: 12,
  },
  avatarText: { color: '#fff', fontSize: 36, fontWeight: '800' },
  name: { color: '#f8fafc', fontSize: 22, fontWeight: '800' },
  role: { color: '#94a3b8', fontSize: 14, marginTop: 4 },
  faceBadge: {
    backgroundColor: '#14532d', borderRadius: 10, paddingHorizontal: 14,
    paddingVertical: 5, marginTop: 10,
  },
  faceBadgeText: { color: '#86efac', fontSize: 13, fontWeight: '600' },
  quickRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  quickCard: {
    flex: 1,
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  quickIcon: { fontSize: 24, marginBottom: 8 },
  quickTitle: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  quickSub: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  card: {
    backgroundColor: '#1e293b', borderRadius: 16, padding: 20, marginBottom: 16,
  },
  cardTitle: { color: '#94a3b8', fontSize: 12, fontWeight: '700', letterSpacing: 1, marginBottom: 16, textTransform: 'uppercase' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#0f172a' },
  infoLabel: { color: '#64748b', fontSize: 14 },
  infoValue: { color: '#f8fafc', fontSize: 14, fontWeight: '600', maxWidth: '55%', textAlign: 'right' },
  logoutBtn: {
    backgroundColor: '#7f1d1d', borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', marginTop: 8,
  },
  logoutText: { color: '#fca5a5', fontWeight: '700', fontSize: 16 },
});
