import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { getErrorMessage, getUser } from '../services/apiClient';
import { meetingService } from '../services/employeeFeaturesService';
import { MeetingItem, MeetingStatus, ParticipantStatus } from '../types';

const MEETING_META: Record<MeetingStatus, { label: string; color: string }> = {
  SCHEDULED: { label: 'Sắp diễn ra', color: '#38bdf8' },
  ONGOING: { label: 'Đang diễn ra', color: '#22c55e' },
  ENDED: { label: 'Đã kết thúc', color: '#64748b' },
  CANCELLED: { label: 'Đã hủy', color: '#ef4444' },
};

const RSVP_META: Record<ParticipantStatus, { label: string; color: string }> = {
  INVITED: { label: 'Chờ phản hồi', color: '#f59e0b' },
  ACCEPTED: { label: 'Đã xác nhận', color: '#22c55e' },
  DECLINED: { label: 'Từ chối', color: '#ef4444' },
  ATTENDED: { label: 'Đã tham gia', color: '#818cf8' },
};

function formatDateTime(iso: string) {
  if (!iso) return '—';
  return `${iso.slice(0, 10)} · ${iso.slice(11, 16)}`;
}

export default function MeetingsScreen() {
  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const fetchMeetings = useCallback(async () => {
    const user = await getUser();
    if (!user?.employeeId) {
      throw new Error('Tài khoản chưa liên kết nhân viên. Liên hệ Admin.');
    }
    const data = await meetingService.getMyMeetings(user.employeeId);
    return { employeeId: user.employeeId, data };
  }, []);

  const loadMeetings = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetchMeetings();
      setEmployeeId(res.employeeId);
      setMeetings(res.data);
      setError('');
    } catch (e: any) {
      setError(getErrorMessage(e, 'Không tải được lịch họp'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchMeetings]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const res = await fetchMeetings();
        if (active) {
          setEmployeeId(res.employeeId);
          setMeetings(res.data);
          setError('');
        }
      } catch (e: any) {
        if (active) setError(getErrorMessage(e, 'Không tải được lịch họp'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitial();
    return () => { active = false; };
  }, [fetchMeetings]);

  const handleRespond = async (meetingId: number, status: 'ACCEPTED' | 'DECLINED') => {
    if (!employeeId || updatingId) return;
    setUpdatingId(meetingId);
    try {
      await meetingService.updateParticipantStatus(meetingId, employeeId, status);
      await loadMeetings(true);
    } catch (e: any) {
      Alert.alert('Lỗi', getErrorMessage(e));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backText}>← Quay lại</Text>
        </TouchableOpacity>
        <Text style={styles.title}>📅 Lịch họp của tôi</Text>
        <View style={{ width: 70 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#6366f1" />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>⚠️ {error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => loadMeetings()}>
            <Text style={styles.retryText}>Thử lại</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={meetings}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadMeetings(true);
              }}
              tintColor="#6366f1"
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.muted}>Bạn chưa có cuộc họp nào</Text>
            </View>
          }
          renderItem={({ item }) => {
            const st = MEETING_META[item.status] ?? { label: item.status, color: '#94a3b8' };
            const me = item.participants?.find((p) => p.employee?.id === employeeId);
            const rsvp = me ? RSVP_META[me.status] : null;
            const canRespond =
              !!me && (item.status === 'SCHEDULED' || item.status === 'ONGOING') && me.status !== 'ATTENDED';

            return (
              <View style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={[styles.badge, { backgroundColor: st.color + '22' }]}>
                    <Text style={[styles.badgeText, { color: st.color }]}>{st.label}</Text>
                  </View>
                  {!!item.roomCode && <Text style={styles.roomCode}>{item.roomCode}</Text>}
                </View>

                <Text style={styles.meetingTitle}>{item.title}</Text>
                <Text style={styles.metaText}>
                  🕒 {formatDateTime(item.scheduledAt)} ({item.durationMinutes ?? 60} phút)
                </Text>
                {!!item.organizer?.fullName && (
                  <Text style={styles.metaText}>👤 Chủ trì: {item.organizer.fullName}</Text>
                )}
                {!!item.description && (
                  <Text style={styles.descText}>{item.description}</Text>
                )}

                {rsvp && (
                  <View style={styles.rsvpRow}>
                    <Text style={[styles.rsvpStatus, { color: rsvp.color }]}>
                      Trạng thái của bạn: {rsvp.label}
                    </Text>
                  </View>
                )}

                {canRespond && (
                  <View style={styles.btnRow}>
                    <TouchableOpacity
                      style={[
                        styles.actionBtn,
                        { backgroundColor: '#166534' },
                        me?.status === 'ACCEPTED' && styles.selectedBtn,
                      ]}
                      onPress={() => handleRespond(item.id, 'ACCEPTED')}
                      disabled={updatingId === item.id}
                    >
                      <Text style={styles.actionBtnText}>✓ Tham dự</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.actionBtn,
                        { backgroundColor: '#7f1d1d' },
                        me?.status === 'DECLINED' && styles.selectedBtn,
                      ]}
                      onPress={() => handleRespond(item.id, 'DECLINED')}
                      disabled={updatingId === item.id}
                    >
                      <Text style={styles.actionBtnText}>✕ Từ chối</Text>
                    </TouchableOpacity>
                  </View>
                )}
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
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  badge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  roomCode: { color: '#94a3b8', fontSize: 12, fontWeight: '700' },
  meetingTitle: { color: '#f8fafc', fontSize: 16, fontWeight: '700', marginBottom: 6 },
  metaText: { color: '#cbd5e1', fontSize: 13, marginTop: 2 },
  descText: { color: '#94a3b8', fontSize: 13, marginTop: 8, lineHeight: 19 },
  rsvpRow: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#0f172a' },
  rsvpStatus: { fontSize: 12, fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  actionBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  selectedBtn: { borderWidth: 1.5, borderColor: '#f8fafc' },
  actionBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  muted: { color: '#94a3b8', fontSize: 14 },
  errorText: { color: '#ef4444', fontSize: 15, textAlign: 'center', marginBottom: 16 },
  retryBtn: { backgroundColor: '#6366f1', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  retryText: { color: '#fff', fontWeight: '700' },
});
