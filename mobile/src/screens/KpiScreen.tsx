import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { getErrorMessage, getUser } from '../services/apiClient';
import { kpiService } from '../services/employeeFeaturesService';
import { KpiScoreItem } from '../types';

const RANK_META: Record<string, { label: string; color: string }> = {
  EXCELLENT: { label: 'Xuất sắc', color: '#22c55e' },
  GOOD: { label: 'Tốt', color: '#38bdf8' },
  AVERAGE: { label: 'Trung bình', color: '#f59e0b' },
  POOR: { label: 'Cần cải thiện', color: '#ef4444' },
};

function fmtScore(val?: number | null) {
  return val == null ? 'N/A' : Number(val).toFixed(1);
}

export default function KpiScreen() {
  const [scores, setScores] = useState<KpiScoreItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchKpi = useCallback(async () => {
    const user = await getUser();
    if (!user?.employeeId) {
      throw new Error('Tài khoản chưa liên kết nhân viên. Liên hệ Admin.');
    }
    return kpiService.getMyHistory(user.employeeId);
  }, []);

  const loadKpi = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await fetchKpi();
      setScores(data);
      setError('');
    } catch (e: any) {
      setError(getErrorMessage(e, 'Không tải được dữ liệu KPI'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchKpi]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const data = await fetchKpi();
        if (active) {
          setScores(data);
          setError('');
        }
      } catch (e: any) {
        if (active) setError(getErrorMessage(e, 'Không tải được dữ liệu KPI'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitial();
    return () => { active = false; };
  }, [fetchKpi]);

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backText}>← Quay lại</Text>
        </TouchableOpacity>
        <Text style={styles.title}>📊 Điểm KPI của tôi</Text>
        <View style={{ width: 70 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>⚠️ {error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => loadKpi()}>
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={scores}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadKpi(true);
              }}
              tintColor="#6366f1"
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.muted}>Chưa có kỳ KPI nào được tính</Text>
            </View>
          }
          renderItem={({ item }) => {
            const rk = item.rank ? RANK_META[item.rank] : null;
            return (
              <View style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.periodName}>{item.period?.name || 'Kỳ đánh giá'}</Text>
                  {rk && (
                    <View style={[styles.badge, { backgroundColor: rk.color + '22' }]}>
                      <Text style={[styles.badgeText, { color: rk.color }]}>{rk.label}</Text>
                    </View>
                  )}
                </View>

                {!!item.period && (
                  <Text style={styles.periodRange}>
                    {item.period.startDate} → {item.period.endDate}
                  </Text>
                )}

                <View style={styles.scoreRow}>
                  <View style={styles.scoreBox}>
                    <Text style={styles.scoreVal}>{fmtScore(item.attendanceScore)}</Text>
                    <Text style={styles.scoreLabel}>Chuyên cần (30%)</Text>
                  </View>
                  <View style={styles.scoreBox}>
                    <Text style={styles.scoreVal}>{fmtScore(item.taskScore)}</Text>
                    <Text style={styles.scoreLabel}>Công việc (70%)</Text>
                  </View>
                  <View style={styles.scoreBox}>
                    <Text style={[styles.scoreVal, { color: '#818cf8' }]}>
                      {fmtScore(item.totalScore)}
                    </Text>
                    <Text style={styles.scoreLabel}>Tổng điểm</Text>
                  </View>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', paddingHorizontal: 20, paddingTop: 48 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  backBtn: { width: 70, paddingVertical: 6 },
  backText: { color: '#818cf8', fontSize: 14, fontWeight: '700' },
  title: { color: '#f8fafc', fontSize: 18, fontWeight: '800' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { backgroundColor: '#1e293b', borderRadius: 14, padding: 16, marginBottom: 12 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  periodName: { color: '#f8fafc', fontSize: 16, fontWeight: '700', flex: 1, marginRight: 8 },
  periodRange: { color: '#94a3b8', fontSize: 12, marginBottom: 12 },
  badge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  scoreRow: { flexDirection: 'row', gap: 8, backgroundColor: '#0f172a', borderRadius: 12, padding: 12 },
  scoreBox: { flex: 1, alignItems: 'center' },
  scoreVal: { color: '#f8fafc', fontSize: 20, fontWeight: '800' },
  scoreLabel: { color: '#94a3b8', fontSize: 11, marginTop: 4, textAlign: 'center' },
  muted: { color: '#94a3b8', fontSize: 14 },
  errorText: { color: '#ef4444', fontSize: 15, textAlign: 'center', marginBottom: 16 },
  retryBtn: { backgroundColor: '#6366f1', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  retryText: { color: '#fff', fontWeight: '700' },
});
