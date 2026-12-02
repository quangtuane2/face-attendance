import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { getErrorMessage, getUser } from '../services/apiClient';
import { taskService } from '../services/employeeFeaturesService';
import { TaskComment, TaskItem, TaskPriority, TaskStatus } from '../types';

const STATUS_META: Record<TaskStatus, { label: string; color: string }> = {
  NEW: { label: 'Mới', color: '#38bdf8' },
  IN_PROGRESS: { label: 'Đang làm', color: '#6366f1' },
  REVIEW: { label: 'Chờ duyệt', color: '#f59e0b' },
  DONE: { label: 'Hoàn thành', color: '#22c55e' },
  OVERDUE: { label: 'Quá hạn', color: '#ef4444' },
  CANCELLED: { label: 'Đã hủy', color: '#64748b' },
};

const PRIORITY_META: Record<TaskPriority, { label: string; color: string }> = {
  LOW: { label: 'Thấp', color: '#94a3b8' },
  MEDIUM: { label: 'Trung bình', color: '#38bdf8' },
  HIGH: { label: 'Cao', color: '#f59e0b' },
  URGENT: { label: 'Khẩn cấp', color: '#ef4444' },
};

const FILTERS: { key: 'ALL' | TaskStatus; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'NEW', label: 'Mới' },
  { key: 'IN_PROGRESS', label: 'Đang làm' },
  { key: 'REVIEW', label: 'Chờ duyệt' },
  { key: 'DONE', label: 'Hoàn thành' },
];

export default function TasksScreen() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [filter, setFilter] = useState<'ALL' | TaskStatus>('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Modal chi tiết
  const [selected, setSelected] = useState<TaskItem | null>(null);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchMyTasks = useCallback(async () => {
    const user = await getUser();
    if (!user?.employeeId) {
      throw new Error('Tài khoản chưa liên kết nhân viên. Liên hệ Admin.');
    }
    return taskService.getMyTasks(user.employeeId);
  }, []);

  const loadTasks = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await fetchMyTasks();
      setTasks(list);
      setError('');
    } catch (e: any) {
      setError(getErrorMessage(e, 'Không tải được công việc'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchMyTasks]);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const list = await fetchMyTasks();
        if (active) {
          setTasks(list);
          setError('');
        }
      } catch (e: any) {
        if (active) setError(getErrorMessage(e, 'Không tải được công việc'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadInitial();
    return () => { active = false; };
  }, [fetchMyTasks]);

  const filtered = useMemo(
    () => (filter === 'ALL' ? tasks : tasks.filter((t) => t.status === filter)),
    [tasks, filter],
  );

  const openTask = async (task: TaskItem) => {
    setSelected(task);
    setComments([]);
    setCommentText('');
    setLoadingComments(true);
    try {
      const list = await taskService.getComments(task.id);
      setComments(list);
    } catch {
      // Bỏ qua nếu không tải được bình luận ngay lập tức
    } finally {
      setLoadingComments(false);
    }
  };

  const syncUpdatedTask = (updated: TaskItem) => {
    setSelected(updated);
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
  };

  const handleStatusChange = async (status: 'IN_PROGRESS' | 'REVIEW') => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      const updated = await taskService.updateStatus(selected.id, status);
      syncUpdatedTask(updated);
    } catch (e: any) {
      Alert.alert('Không cập nhật được', getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleProgressChange = async (progress: number) => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      const updated = await taskService.updateProgress(selected.id, progress);
      syncUpdatedTask(updated);
    } catch (e: any) {
      Alert.alert('Không cập nhật được', getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleSendComment = async () => {
    if (!selected || !commentText.trim() || saving) return;
    setSaving(true);
    try {
      const created = await taskService.addComment(selected.id, commentText.trim());
      setComments((prev) => [created, ...prev]);
      setCommentText('');
    } catch (e: any) {
      Alert.alert('Lỗi bình luận', getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#6366f1" />
        <Text style={styles.muted}>Đang tải công việc...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>⚠️ {error}</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => loadTasks()}>
          <Text style={styles.primaryBtnText}>Thử lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isClosed = selected?.status === 'DONE' || selected?.status === 'CANCELLED';

  return (
    <View style={styles.container}>
      <Text style={styles.title}>✅ Công việc của tôi</Text>
      <Text style={styles.subtitle}>{tasks.length} công việc được giao</Text>

      {/* Bộ lọc trạng thái */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={{ gap: 8, paddingRight: 12 }}
      >
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadTasks(true);
            }}
            tintColor="#6366f1"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.muted}>Không có công việc nào</Text>
          </View>
        }
        renderItem={({ item }) => {
          const st = STATUS_META[item.status] ?? { label: item.status, color: '#94a3b8' };
          const pr = PRIORITY_META[item.priority] ?? { label: item.priority, color: '#94a3b8' };
          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() => void openTask(item)}
              activeOpacity={0.85}
            >
              <View style={styles.cardTop}>
                <View style={[styles.badge, { backgroundColor: st.color + '22' }]}>
                  <Text style={[styles.badgeText, { color: st.color }]}>{st.label}</Text>
                </View>
                <Text style={[styles.priorityText, { color: pr.color }]}>● {pr.label}</Text>
              </View>
              <Text style={styles.taskTitle}>{item.title}</Text>
              <View style={styles.metaRow}>
                <Text style={styles.metaText}>
                  Hạn: {item.dueDate || 'Không có'}
                </Text>
                <Text style={styles.metaText}>{item.progress ?? 0}%</Text>
              </View>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.min(100, Math.max(0, item.progress ?? 0))}%` },
                  ]}
                />
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Modal chi tiết công việc */}
      <Modal
        visible={!!selected}
        transparent
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <ScrollView style={{ maxHeight: '85%' }}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{selected?.title}</Text>
                <TouchableOpacity onPress={() => setSelected(null)}>
                  <Text style={styles.closeText}>✕</Text>
                </TouchableOpacity>
              </View>

              {!!selected?.description && (
                <Text style={styles.descText}>{selected.description}</Text>
              )}

              <Text style={styles.metaDetail}>
                Người giao: {selected?.creator?.fullName || '—'} · Hạn: {selected?.dueDate || '—'}
              </Text>

              {/* Cập nhật trạng thái & tiến độ */}
              {!isClosed && (
                <View style={styles.controlBox}>
                  <Text style={styles.sectionLabel}>Chuyển trạng thái</Text>
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[
                        styles.actionChip,
                        selected?.status === 'IN_PROGRESS' && styles.actionChipActive,
                      ]}
                      onPress={() => handleStatusChange('IN_PROGRESS')}
                      disabled={saving}
                    >
                      <Text style={styles.actionChipText}>Đang làm</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.actionChip,
                        selected?.status === 'REVIEW' && styles.actionChipActive,
                      ]}
                      onPress={() => handleStatusChange('REVIEW')}
                      disabled={saving}
                    >
                      <Text style={styles.actionChipText}>Gửi duyệt</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.sectionLabel, { marginTop: 12 }]}>
                    Tiến độ ({selected?.progress ?? 0}%)
                  </Text>
                  <View style={styles.actionRow}>
                    {[0, 25, 50, 75, 100].map((pct) => (
                      <TouchableOpacity
                        key={pct}
                        style={[
                          styles.pctChip,
                          selected?.progress === pct && styles.actionChipActive,
                        ]}
                        onPress={() => handleProgressChange(pct)}
                        disabled={saving}
                      >
                        <Text style={styles.actionChipText}>{pct}%</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {/* Bình luận */}
              <Text style={[styles.sectionLabel, { marginTop: 14 }]}>
                Bình luận ({comments.length})
              </Text>
              <View style={styles.commentInputRow}>
                <TextInput
                  style={styles.commentInput}
                  value={commentText}
                  onChangeText={setCommentText}
                  placeholder="Viết bình luận..."
                  placeholderTextColor="#64748b"
                />
                <TouchableOpacity
                  style={styles.sendBtn}
                  onPress={handleSendComment}
                  disabled={saving || !commentText.trim()}
                >
                  <Text style={styles.sendBtnText}>Gửi</Text>
                </TouchableOpacity>
              </View>

              {loadingComments ? (
                <ActivityIndicator color="#6366f1" style={{ marginVertical: 12 }} />
              ) : comments.length === 0 ? (
                <Text style={styles.muted}>Chưa có bình luận</Text>
              ) : (
                comments.map((c) => (
                  <View key={c.id} style={styles.commentItem}>
                    <Text style={styles.commentAuthor}>{c.author?.fullName || 'Nhân viên'}</Text>
                    <Text style={styles.commentBody}>{c.content}</Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a', paddingHorizontal: 20, paddingTop: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a', padding: 24 },
  title: { color: '#f8fafc', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#94a3b8', fontSize: 13, marginTop: 2, marginBottom: 12 },
  filterBar: { maxHeight: 42, marginBottom: 12 },
  filterChip: {
    backgroundColor: '#1e293b',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  filterChipActive: { backgroundColor: '#6366f1', borderColor: '#6366f1' },
  filterText: { color: '#94a3b8', fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: '#fff' },
  card: { backgroundColor: '#1e293b', borderRadius: 14, padding: 16, marginBottom: 10 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  badge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  priorityText: { fontSize: 12, fontWeight: '600' },
  taskTitle: { color: '#f8fafc', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  metaText: { color: '#94a3b8', fontSize: 12 },
  progressTrack: { height: 6, backgroundColor: '#0f172a', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#6366f1' },
  emptyBox: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 40 },
  muted: { color: '#94a3b8', marginTop: 8, fontSize: 13 },
  errorText: { color: '#ef4444', fontSize: 15, textAlign: 'center', marginBottom: 16 },
  primaryBtn: { backgroundColor: '#6366f1', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 10 },
  primaryBtnText: { color: '#fff', fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  modalCard: { backgroundColor: '#1e293b', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  modalTitle: { color: '#f8fafc', fontSize: 18, fontWeight: '800', flex: 1 },
  closeText: { color: '#94a3b8', fontSize: 20, paddingHorizontal: 6 },
  descText: { color: '#cbd5e1', fontSize: 14, marginTop: 10, lineHeight: 20 },
  metaDetail: { color: '#94a3b8', fontSize: 12, marginTop: 8 },
  controlBox: { backgroundColor: '#0f172a', borderRadius: 12, padding: 14, marginTop: 14 },
  sectionLabel: { color: '#cbd5e1', fontSize: 13, fontWeight: '700', marginBottom: 8 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionChip: { backgroundColor: '#334155', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  pctChip: { backgroundColor: '#334155', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  actionChipActive: { backgroundColor: '#6366f1' },
  actionChipText: { color: '#f8fafc', fontSize: 12, fontWeight: '700' },
  commentInputRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  commentInput: {
    flex: 1,
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#f8fafc',
    fontSize: 14,
  },
  sendBtn: { backgroundColor: '#6366f1', paddingHorizontal: 16, justifyContent: 'center', borderRadius: 10 },
  sendBtnText: { color: '#fff', fontWeight: '700' },
  commentItem: { backgroundColor: '#0f172a', borderRadius: 10, padding: 10, marginBottom: 8 },
  commentAuthor: { color: '#818cf8', fontSize: 12, fontWeight: '700', marginBottom: 2 },
  commentBody: { color: '#e2e8f0', fontSize: 13 },
});
