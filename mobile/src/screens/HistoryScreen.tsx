import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, FlatList, StyleSheet, ActivityIndicator,
  TouchableOpacity, RefreshControl,
} from 'react-native';
import { getUser } from '../services/apiClient';
import { attendanceService } from '../services/attendanceService';
import { AttendanceLog } from '../types';

function statusColor(s: string) {
  if (s === 'ON_TIME') return '#22c55e';
  if (s === 'LATE') return '#f59e0b';
  if (s === 'EARLY_LEAVE') return '#f97316';
  return '#94a3b8';
}
function statusText(s: string) {
  if (s === 'ON_TIME') return 'Đúng giờ';
  if (s === 'LATE') return 'Trễ';
  if (s === 'EARLY_LEAVE') return 'Về sớm';
  return s;
}
function formatTime(iso: string) {
  return iso ? iso.substring(11, 16) : '--:--';
}
function formatDate(iso: string) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' });
}
function loadErrorMessage(e: any) {
  if (e?.message?.includes('Network')) return 'Không kết nối được server';
  if (e?.message?.includes('Tài khoản chưa liên kết')) return e.message;
  return 'Tải dữ liệu thất bại';
}

export default function HistoryScreen() {
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    const user = await getUser();
    if (!user?.employeeId) throw new Error('Tài khoản chưa liên kết nhân viên. Liên hệ Admin.');
    return attendanceService.getLogs(user.employeeId);
  }, []);

  const fetchLogs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await loadLogs();
      setError('');
      setLogs(data);
    } catch (e: any) {
      setError(loadErrorMessage(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadLogs]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const data = await loadLogs();
        if (active) {
          setError('');
          setLogs(data);
        }
      } catch (e: any) {
        if (active) setError(loadErrorMessage(e));
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitial();
    return () => { active = false; };
  }, [loadLogs]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchLogs(true);
  };

  const renderItem = ({ item }: { item: AttendanceLog }) => (
    <View style={styles.card}>
      <View style={styles.cardLeft}>
        <Text style={styles.checkType}>
          {item.checkType === 'IN' ? '🟢 Vào' : '🔴 Ra'}
        </Text>
        <Text style={styles.date}>{formatDate(item.checkTime)}</Text>
      </View>
      <View style={styles.cardRight}>
        <Text style={styles.time}>{formatTime(item.checkTime)}</Text>
        <View style={[styles.badge, { backgroundColor: statusColor(item.status) + '22' }]}>
          <Text style={[styles.badgeText, { color: statusColor(item.status) }]}>
            {statusText(item.status)}
          </Text>
        </View>
      </View>
      {item.confidenceScore !== undefined && (
        <Text style={styles.confidence}>
          AI: {Math.round(item.confidenceScore * 100)}%
        </Text>
      )}
    </View>
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#6366f1" />
        <Text style={styles.loadingText}>Đang tải lịch sử...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>⚠️ {error}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => fetchLogs()}>
          <Text style={styles.retryText}>Thử lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>📋 Lịch sử chấm công</Text>
      <Text style={styles.subtitle}>30 ngày gần nhất · {logs.length} bản ghi</Text>

      {logs.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyText}>Chưa có dữ liệu chấm công</Text>
        </View>
      ) : (
        <FlatList
          data={logs}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: 24 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6366f1" />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', paddingHorizontal: 20, paddingTop: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' },
  title: { color: '#f8fafc', fontSize: 20, fontWeight: '800', marginBottom: 4 },
  subtitle: { color: '#94a3b8', fontSize: 13, marginBottom: 16 },
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardLeft: { flex: 1 },
  cardRight: { alignItems: 'flex-end', gap: 6 },
  checkType: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  date: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  time: { color: '#f8fafc', fontSize: 22, fontWeight: '800' },
  badge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  confidence: { color: '#475569', fontSize: 11, position: 'absolute', bottom: 8, right: 16 },
  loadingText: { color: '#94a3b8', marginTop: 12 },
  errorText: { color: '#ef4444', fontSize: 15, textAlign: 'center', marginBottom: 16 },
  retryBtn: { backgroundColor: '#6366f1', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  retryText: { color: '#fff', fontWeight: '700' },
  emptyText: { color: '#94a3b8', fontSize: 15 },
});
