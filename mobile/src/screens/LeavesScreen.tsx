import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { getErrorMessage, getUser } from '../services/apiClient';
import { workdayService } from '../services/employeeFeaturesService';
import { LeaveRequest, WorkdayDay } from '../types';

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function nextWorkday(offsetDays = 1): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  while (d.getDay() === 0) {
    d.setDate(d.getDate() + 1);
  }
  return toIsoDate(d);
}

const STATUS_META: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Chờ duyệt', color: '#f59e0b' },
  APPROVED: { label: 'Đã duyệt', color: '#22c55e' },
  REJECTED: { label: 'Từ chối', color: '#ef4444' },
  CANCELLED: { label: 'Đã rút', color: '#64748b' },
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default function LeavesScreen() {
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [days, setDays] = useState<WorkdayDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Modal tạo đơn
  const [modalOpen, setModalOpen] = useState(false);
  const [startDate, setStartDate] = useState(() => nextWorkday(1));
  const [endDate, setEndDate] = useState(() => nextWorkday(1));
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchLeaveData = useCallback(async () => {
    const user = await getUser();
    if (!user?.employeeId) {
      throw new Error('Tài khoản chưa liên kết nhân viên. Liên hệ Admin.');
    }
    const now = new Date();
    const firstOfMonth = toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
    const today = toIsoDate(now);

    const [calendarRows, leaveList] = await Promise.all([
      workdayService.getCalendar(firstOfMonth, today),
      workdayService.getLeaves(),
    ]);

    const myRow = calendarRows.find((r) => r.employeeId === user.employeeId);
    return {
      days: myRow?.days ?? [],
      leaves: leaveList.filter((l) => l.employee?.id === user.employeeId),
    };
  }, []);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await fetchLeaveData();
      setDays(data.days);
      setLeaves(data.leaves);
      setError('');
    } catch (e: any) {
      setError(getErrorMessage(e, 'Không tải được dữ liệu nghỉ phép'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchLeaveData]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const data = await fetchLeaveData();
        if (active) {
          setDays(data.days);
          setLeaves(data.leaves);
          setError('');
        }
      } catch (e: any) {
        if (active) setError(getErrorMessage(e, 'Không tải được dữ liệu nghỉ phép'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitial();
    return () => { active = false; };
  }, [fetchLeaveData]);

  const summary = useMemo(() => {
    const counts = { present: 0, late: 0, leave: 0, absent: 0 };
    for (const d of days) {
      if (d.status === 'PRESENT') counts.present += 1;
      else if (d.status === 'LATE' || d.late) counts.late += 1;
      else if (d.status === 'EXCUSED_ABSENCE') counts.leave += 1;
      else if (d.status === 'ABSENT' || d.status === 'INCOMPLETE') counts.absent += 1;
    }
    return counts;
  }, [days]);

  const handleSubmit = async () => {
    if (!DATE_RE.test(startDate.trim()) || !DATE_RE.test(endDate.trim())) {
      Alert.alert('Sai định dạng', 'Nhập ngày theo dạng YYYY-MM-DD (vd: 2026-12-05).');
      return;
    }
    if (!reason.trim()) {
      Alert.alert('Thiếu lý do', 'Vui lòng nhập lý do xin nghỉ.');
      return;
    }
    setSubmitting(true);
    try {
      await workdayService.submitLeave({
        startDate: startDate.trim(),
        endDate: endDate.trim(),
        reason: reason.trim(),
      });
      setModalOpen(false);
      setReason('');
      await loadData(true);
      Alert.alert('Thành công', 'Đã gửi đơn xin nghỉ phép.');
    } catch (e: any) {
      Alert.alert('Không gửi được đơn', getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = (item: LeaveRequest) => {
    Alert.alert(
      'Rút đơn xin nghỉ',
      `Bạn muốn hủy đơn nghỉ từ ${item.startDate} đến ${item.endDate}?`,
      [
        { text: 'Không', style: 'cancel' },
        {
          text: 'Rút đơn',
          style: 'destructive',
          onPress: async () => {
            try {
              await workdayService.cancelLeave(item.id);
              await loadData(true);
            } catch (e: any) {
              Alert.alert('Lỗi', getErrorMessage(e));
            }
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#6366f1" />
        <Text style={styles.muted}>Đang tải bảng công & đơn nghỉ...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>⚠️ {error}</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => loadData()}>
          <Text style={styles.primaryBtnText}>Thử lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>📅 Công & Nghỉ phép</Text>
          <Text style={styles.subtitle}>
            Tháng {new Date().getMonth() + 1}/{new Date().getFullYear()}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => {
            const d = nextWorkday(1);
            setStartDate(d);
            setEndDate(d);
            setModalOpen(true);
          }}
        >
          <Text style={styles.addBtnText}>+ Xin nghỉ</Text>
        </TouchableOpacity>
      </View>

      {/* Tóm tắt công tháng */}
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: '#22c55e' }]}>{summary.present}</Text>
          <Text style={styles.statLabel}>Đủ công</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: '#f59e0b' }]}>{summary.late}</Text>
          <Text style={styles.statLabel}>Đi trễ</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: '#38bdf8' }]}>{summary.leave}</Text>
          <Text style={styles.statLabel}>Có phép</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statNum, { color: '#ef4444' }]}>{summary.absent}</Text>
          <Text style={styles.statLabel}>Vắng/Thiếu</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Đơn xin nghỉ phép ({leaves.length})</Text>

      <FlatList
        data={leaves}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadData(true);
            }}
            tintColor="#6366f1"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.muted}>Chưa có đơn xin nghỉ phép nào</Text>
          </View>
        }
        renderItem={({ item }) => {
          const meta = STATUS_META[item.status] ?? { label: item.status, color: '#94a3b8' };
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.dateRange}>
                  {item.startDate === item.endDate
                    ? item.startDate
                    : `${item.startDate} → ${item.endDate}`}
                </Text>
                <View style={[styles.badge, { backgroundColor: meta.color + '22' }]}>
                  <Text style={[styles.badgeText, { color: meta.color }]}>{meta.label}</Text>
                </View>
              </View>
              <Text style={styles.reasonText}>{item.reason}</Text>
              {!!item.reviewNote && (
                <Text style={styles.noteText}>Ghi chú duyệt: {item.reviewNote}</Text>
              )}
              {item.status === 'PENDING' && (
                <TouchableOpacity style={styles.cancelBtn} onPress={() => handleCancel(item)}>
                  <Text style={styles.cancelBtnText}>Rút đơn</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        }}
      />

      {/* Modal gửi đơn mới */}
      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Gửi đơn xin nghỉ phép</Text>

            <View style={styles.quickDays}>
              <TouchableOpacity
                style={styles.chip}
                onPress={() => {
                  const d = nextWorkday(0);
                  setStartDate(d);
                  setEndDate(d);
                }}
              >
                <Text style={styles.chipText}>Hôm nay</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.chip}
                onPress={() => {
                  const d = nextWorkday(1);
                  setStartDate(d);
                  setEndDate(d);
                }}
              >
                <Text style={styles.chipText}>Ngày mai</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Từ ngày (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={startDate}
              onChangeText={setStartDate}
              placeholder="2026-12-05"
              placeholderTextColor="#64748b"
            />

            <Text style={styles.inputLabel}>Đến ngày (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={endDate}
              onChangeText={setEndDate}
              placeholder="2026-12-05"
              placeholderTextColor="#64748b"
            />

            <Text style={styles.inputLabel}>Lý do nghỉ</Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
              value={reason}
              onChangeText={setReason}
              placeholder="Nhập lý do xin nghỉ..."
              placeholderTextColor="#64748b"
              multiline
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#334155' }]}
                onPress={() => setModalOpen(false)}
                disabled={submitting}
              >
                <Text style={styles.modalBtnText}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#6366f1' }]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.modalBtnText}>Gửi đơn</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', paddingHorizontal: 20, paddingTop: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a', padding: 24 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  title: { color: '#f8fafc', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#94a3b8', fontSize: 13, marginTop: 2 },
  addBtn: { backgroundColor: '#6366f1', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  statBox: { flex: 1, backgroundColor: '#1e293b', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  statNum: { fontSize: 20, fontWeight: '800' },
  statLabel: { color: '#94a3b8', fontSize: 11, marginTop: 2 },
  sectionTitle: { color: '#cbd5e1', fontSize: 14, fontWeight: '700', marginBottom: 10 },
  card: { backgroundColor: '#1e293b', borderRadius: 14, padding: 16, marginBottom: 10 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  dateRange: { color: '#f8fafc', fontSize: 15, fontWeight: '700' },
  badge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  reasonText: { color: '#cbd5e1', fontSize: 14, lineHeight: 20 },
  noteText: { color: '#94a3b8', fontSize: 12, marginTop: 6, fontStyle: 'italic' },
  cancelBtn: {
    alignSelf: 'flex-end',
    marginTop: 10,
    backgroundColor: '#7f1d1d',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  cancelBtnText: { color: '#fca5a5', fontSize: 12, fontWeight: '700' },
  emptyBox: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 40 },
  muted: { color: '#94a3b8', marginTop: 10, fontSize: 14 },
  errorText: { color: '#ef4444', fontSize: 15, textAlign: 'center', marginBottom: 16 },
  primaryBtn: { backgroundColor: '#6366f1', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#1e293b', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  modalTitle: { color: '#f8fafc', fontSize: 18, fontWeight: '800', marginBottom: 12 },
  quickDays: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  chip: { backgroundColor: '#334155', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  chipText: { color: '#e2e8f0', fontSize: 12, fontWeight: '600' },
  inputLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#f8fafc',
    fontSize: 14,
    marginBottom: 12,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  modalBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
