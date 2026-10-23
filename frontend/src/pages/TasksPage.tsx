import Modal from '../components/Modal'
import AppIcon from '../components/AppIcon'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { taskApi, employeeApi, departmentApi, reportApi, downloadBlob } from '../services/api'

// Types
type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
type TaskStatus = 'NEW' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CANCELLED' | 'OVERDUE'

interface Task {
  id: number
  title: string
  description?: string
  priority: Priority
  status: TaskStatus
  progress: number
  dueDate?: string
  startDate?: string
  creator?: { id: number; fullName: string }
  assignee?: { id: number; fullName: string }
  department?: { id: number; name: string }
  createdAt: string
}

interface Comment {
  id: number
  content: string
  author: { id: number; fullName: string }
  createdAt: string
}

//  Helpers
const COLUMNS: { key: TaskStatus; label: string; color: string }[] = [
  { key: 'NEW', label: 'Mới', color: '#2563eb' },
  { key: 'IN_PROGRESS', label: 'Đang làm', color: '#f59e0b' },
  { key: 'REVIEW', label: 'Chờ duyệt', color: '#0f766e' },
  { key: 'DONE', label: 'Hoàn thành', color: '#10b981' },
]

const PRIORITY_MAP: Record<Priority, { label: string; color: string; bg: string }> = {
  LOW: { label: 'Thấp', color: '#64748b', bg: '#f1f5f9' },
  MEDIUM: { label: 'Trung bình', color: '#d97706', bg: '#fef3c7' },
  HIGH: { label: 'Cao', color: '#dc2626', bg: '#fee2e2' },
  URGENT: { label: 'Khẩn cấp', color: '#0f766e', bg: '#f0fdfa' },
}

const fmtDate = (d?: string) => d ? new Date(d).toLocaleDateString('vi-VN') : '—'
const isOverdue = (t: Task) =>
  t.dueDate && t.status !== 'DONE' && t.status !== 'CANCELLED'
    ? new Date(t.dueDate) < new Date()
    : false

// Empty form state
const emptyForm = () => ({
  title: '', description: '', priority: 'MEDIUM' as Priority,
  status: 'NEW' as TaskStatus, creatorId: '', assigneeId: '',
  departmentId: '', startDate: '', dueDate: '', progress: 0,
})

// Role helpers
const getCurrentUser = () => JSON.parse(localStorage.getItem('user') || '{}')
const getCurrentRole = () => getCurrentUser().role || 'CHUYEN_VIEN'
const isCHUYEN_VIEN  = () => getCurrentRole() === 'CHUYEN_VIEN'
const isManager      = () => ['ADMIN', 'TRUONG_PHONG', 'PHO_PHONG'].includes(getCurrentRole())

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [employees, setEmployees] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<'kanban' | 'list'>('kanban')

  // Modal – tạo / sửa task
  const [showModal, setShowModal] = useState(false)
  const [editTask, setEditTask] = useState<Task | null>(null)
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  // Detail panel – xem chi tiết + bình luận
  const [detailTask, setDetailTask] = useState<Task | null>(null)
  const [comments, setComments] = useState<Comment[]>([])
  const [newComment, setNewComment] = useState('')
  const [loadingCmt, setLoadingCmt] = useState(false)
  const [editingProgress, setEditingProgress] = useState(false)
  const [localProgress, setLocalProgress] = useState(0)

  // Bộ lọc
  const [filterStatus, setFilterStatus] = useState('')
  const [filterPriority, setFilterPriority] = useState('')

  // Load – Chuyên viên chỉ thấy task được giao cho mình
  const load = async () => {
    setLoading(true)
    try {
      const user = getCurrentUser()
      const params: any = {
        status:   filterStatus   || undefined,
        priority: filterPriority || undefined,
      }
      // Chuyên viên: chỉ load task assignee = mình
      if (isCHUYEN_VIEN() && user.employeeId) {
        params.assigneeId = user.employeeId
      }

      const promises: Promise<any>[] = [taskApi.getAll(params)]
      // Managers mới cần load danh sách nhân viên / phòng ban để giao việc
      if (isManager()) {
        promises.push(employeeApi.getAll(), departmentApi.getAll())
      }
      const [tRes, eRes, dRes] = await Promise.all(promises)
      setTasks(tRes.data as Task[])
      if (eRes) setEmployees(eRes.data as any[])
      if (dRes) setDepartments(dRes.data as any[])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [filterStatus, filterPriority])

  // Open modal
  const openCreate = () => {
    setEditTask(null)
    setForm({ ...emptyForm(), creatorId: String(getCurrentUser().employeeId || '') })
    setFormError('')
    setShowModal(true)
  }

  const openEdit = (t: Task) => {
    setFormError('')
    setEditTask(t)
    setForm({
      title: t.title,
      description: t.description || '',
      priority: t.priority,
      status: t.status,
      creatorId: String(t.creator?.id || ''),
      assigneeId: String(t.assignee?.id || ''),
      departmentId: String(t.department?.id || ''),
      startDate: t.startDate || '',
      dueDate: t.dueDate || '',
      progress: t.progress,
    })
    setShowModal(true)
  }

  //Save
  const handleSave = async () => {
    if (!form.title.trim()) { setFormError('Vui lòng nhập tiêu đề công việc.'); return }
    if (!form.creatorId) { setFormError('Vui lòng chọn người giao công việc.'); return }
    if (form.startDate && form.dueDate && form.dueDate < form.startDate) {
      setFormError('Hạn hoàn thành phải bằng hoặc sau ngày bắt đầu.'); return
    }
    setFormError('')
    setSaving(true)
    try {
      const payload = {
        ...form,
        creatorId: Number(form.creatorId) || undefined,
        assigneeId: Number(form.assigneeId) || undefined,
        departmentId: Number(form.departmentId) || undefined,
        dueDate: form.dueDate || undefined,
        startDate: form.startDate || undefined,
      }
      if (editTask) await taskApi.update(editTask.id, payload)
      else await taskApi.create(payload)
      setShowModal(false)
      setDetailTask(null)
      toast.success(editTask ? 'Đã cập nhật công việc' : 'Đã tạo công việc')
      load()
    } catch {
      setFormError('Không thể lưu công việc. Vui lòng kiểm tra thông tin và thử lại.')
    } finally {
      setSaving(false)
    }
  }

  // Soft delete – chuyển sang CANCELLED (không xóa khỏi DB)
  const handleDelete = async (id: number) => {
    if (!confirm('Hủy công việc này? Công việc sẽ được chuyển sang trạng thái "Đã hủy" và vẫn lưu trong hệ thống.')) return
    await taskApi.delete(id)
    // Cập nhật trực tiếp trong list và detail panel thay vì reload toàn bộ
    setTasks(prev => prev.map(t => t.id === id ? { ...t, status: 'CANCELLED' as TaskStatus } : t))
    if (detailTask?.id === id) setDetailTask(prev => prev ? { ...prev, status: 'CANCELLED' as TaskStatus } : null)
  }

  // Quick status change (Kanban)
  const moveStatus = async (id: number, status: TaskStatus) => {
    await taskApi.updateStatus(id, status)
    load()
  }

  // Detail panel
  const openDetail = async (t: Task) => {
    setDetailTask(t)
    setLocalProgress(t.progress || 0)
    setEditingProgress(false)
    setLoadingCmt(true)
    try {
      const res = await taskApi.getComments(t.id)
      setComments(res.data as Comment[])
    } finally {
      setLoadingCmt(false)
    }
  }

  // Cập nhật tiến độ nhanh
  const handleProgressSave = async () => {
    if (!detailTask) return
    const response = await taskApi.updateProgress(detailTask.id, localProgress)
    const updated = response.data as Task
    setDetailTask(updated)
    setEditingProgress(false)
    // Cập nhật trong danh sách tasks
    setTasks(prev => prev.map(t => t.id === detailTask.id ? updated : t))
  }

  const submitComment = async () => {
    if (!newComment.trim() || !detailTask) return
    const user = JSON.parse(localStorage.getItem('user') || '{}')
    // Bình luận gắn với nhân viên đã liên kết tài khoản.
    const emp = user.employeeId ? { id: user.employeeId } : null
    if (!emp) { alert('Không tìm thấy nhân viên để bình luận'); return }
    await taskApi.addComment(detailTask.id, emp.id, newComment)
    setNewComment('')
    const res = await taskApi.getComments(detailTask.id)
    setComments(res.data as Comment[])
  }

  // Grouped tasks for Kanban
  const grouped = (key: TaskStatus) => tasks.filter(t => t.status === key)

  // RENDER
  return (
    <div className="workflow-page tasks-page">

      {/*  Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20, flexWrap: 'wrap' }}>
        <div>
          <h1 className="page-title"><AppIcon symbol="✅" /> Công việc</h1>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>
            {isCHUYEN_VIEN()
              ? 'Danh sách công việc được giao cho bạn'
              : 'Giao việc, theo dõi tiến độ giữa các phòng ban'}
          </p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {/* Filter status */}
          <select
            className="btn btn-secondary"
            style={{ padding: '6px 12px', fontSize: 13 }}
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="NEW">Mới</option>
            <option value="IN_PROGRESS">Đang làm</option>
            <option value="REVIEW">Chờ duyệt</option>
            <option value="DONE">Hoàn thành</option>
          </select>
          {/* Filter priority */}
          <select
            className="btn btn-secondary"
            style={{ padding: '6px 12px', fontSize: 13 }}
            value={filterPriority}
            onChange={e => setFilterPriority(e.target.value)}
          >
            <option value="">Tất cả mức độ</option>
            <option value="LOW">Thấp</option>
            <option value="MEDIUM">Trung bình</option>
            <option value="HIGH">Cao</option>
            <option value="URGENT">Khẩn cấp</option>
          </select>
          {/* View toggle */}
          <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
            <button
              className={`btn ${view === 'kanban' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ borderRadius: 0, border: 'none' }}
              onClick={() => setView('kanban')}
            ><AppIcon symbol="📊" /> Kanban</button>
            <button
              className={`btn ${view === 'list' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ borderRadius: 0, border: 'none' }}
              onClick={() => setView('list')}
            ><AppIcon symbol="☰" /> Danh sách</button>
          </div>
          {isManager() && (
            <>
              <button
                className="btn btn-secondary"
                onClick={() => reportApi.exportTasksExcel().then(res => downloadBlob(res.data, 'Danh_Sach_Cong_Viec.xlsx'))}
              >
                <AppIcon symbol="📊" /> Xuất Excel
              </button>
              <button className="btn btn-primary" onClick={openCreate}>+ Tạo công việc</button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 60, color: 'var(--text-muted)' }}>
          <AppIcon symbol="⏳" /> Đang tải...
        </div>
      ) : (
        <div className="workflow-layout">

          {/* Main area */}
          <div className="workflow-main">
            {view === 'kanban' ? (
              /* KANBAN VIEW */
              <div className="kanban-board">
                {COLUMNS.map(col => (
                  <div className="kanban-column" key={col.key} style={{
                    flex: 1, minWidth: 220,
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    overflow: 'hidden',
                  }}>
                    {/* Column header */}
                    <div style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--border)',
                      display: 'flex', alignItems: 'center', gap: 8,
                    }}>
                      <span style={{
                        width: 10, height: 10, borderRadius: '50%',
                        background: col.color, flexShrink: 0,
                      }} />
                      <span style={{ fontWeight: 600, fontSize: 14 }}>{col.label}</span>
                      <span style={{
                        marginLeft: 'auto', background: col.color + '22',
                        color: col.color, borderRadius: 20,
                        fontSize: 12, fontWeight: 700,
                        padding: '2px 8px',
                      }}>{grouped(col.key).length}</span>
                    </div>

                    {/* Cards */}
                    <div style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 100 }}>
                      {grouped(col.key).map(task => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          onOpen={() => openDetail(task)}
                          onEdit={() => openEdit(task)}
                          onDelete={() => handleDelete(task.id)}
                          onMove={moveStatus}
                          columns={COLUMNS}
                        />
                      ))}
                      {grouped(col.key).length === 0 && (
                        <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, padding: '20px 0' }}>
                          Chưa có công việc
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* LIST VIEW */
              <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--surface-2)', fontSize: 13, color: 'var(--text-muted)' }}>
                      {['Tiêu đề', 'Phòng ban', 'Người nhận', 'Ưu tiên', 'Tiến độ', 'Deadline', 'Trạng thái', ''].map(h => (
                        <th key={h} style={{ padding: '10px 14px', textAlign: 'left', fontWeight: 600 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map((t, i) => {
                      const p = PRIORITY_MAP[t.priority]
                      const over = isOverdue(t)
                      return (
                        <tr key={t.id} style={{
                          borderTop: '1px solid var(--border)',
                          background: i % 2 === 0 ? 'transparent' : 'var(--surface-2)',
                          cursor: 'pointer',
                        }}
                          onClick={() => openDetail(t)}
                        >
                          <td style={{ padding: '10px 14px', fontWeight: 500, maxWidth: 240 }}>
                            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {over && <span title="Quá hạn"><AppIcon symbol="⚠️" /> </span>}{t.title}
                            </div>
                          </td>
                          <td style={{ padding: '10px 14px', fontSize: 13, color: 'var(--text-muted)' }}>
                            {t.department?.name || '—'}
                          </td>
                          <td style={{ padding: '10px 14px', fontSize: 13 }}>
                            {t.assignee?.fullName || '—'}
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{
                              fontSize: 12, fontWeight: 600, padding: '2px 8px', borderRadius: 20,
                              color: p.color, background: p.bg,
                            }}>{p.label}</span>
                          </td>
                          <td style={{ padding: '10px 14px', minWidth: 100 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <div style={{ flex: 1, height: 6, background: 'var(--border)', borderRadius: 3, overflow: 'hidden' }}>
                                <div style={{ width: t.progress + '%', height: '100%', background: '#10b981', transition: 'width .3s' }} />
                              </div>
                              <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 28 }}>{t.progress}%</span>
                            </div>
                          </td>
                          <td style={{ padding: '10px 14px', fontSize: 13, color: over ? '#dc2626' : 'var(--text-muted)' }}>
                            {fmtDate(t.dueDate)}
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <StatusBadge status={t.status} />
                          </td>
                          <td style={{ padding: '10px 14px' }} onClick={e => e.stopPropagation()}>
                            <div style={{ display: 'flex', gap: 4 }}>
                              {isManager() && <><button className="btn btn-secondary btn-icon btn-sm" title="Sửa" onClick={() => openEdit(t)}><AppIcon symbol="✏️" /></button>
                              <button className="btn btn-secondary btn-icon btn-sm" title="Xóa" onClick={() => handleDelete(t.id)}><AppIcon symbol="🗑️" /></button></>}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                    {tasks.length === 0 && (
                      <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                        Chưa có công việc nào
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Detail Panel */}
          {detailTask && (
            <div className="detail-panel" style={{
              width: 360, flexShrink: 0,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              display: 'flex', flexDirection: 'column',
              overflow: 'hidden',
            }}>
              {/* Panel header */}
              <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.4 }}>{detailTask.title}</div>
                  <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <StatusBadge status={detailTask.status} />
                    <span style={{
                      fontSize: 11, fontWeight: 600, padding: '2px 7px', borderRadius: 20,
                      color: PRIORITY_MAP[detailTask.priority].color,
                      background: PRIORITY_MAP[detailTask.priority].bg,
                    }}>{PRIORITY_MAP[detailTask.priority].label}</span>
                  </div>
                </div>
                <button aria-label="Đóng" className="btn btn-secondary btn-icon btn-sm" onClick={() => setDetailTask(null)}><AppIcon symbol="✕" /></button>
              </div>

              {/* Panel body */}
              <div style={{ flex: 1, overflow: 'auto', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>

                {/* Info grid */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 12px', fontSize: 13 }}>
                  <InfoRow icon="👤" label="Người giao" value={detailTask.creator?.fullName} />
                  <InfoRow icon="🙋" label="Người nhận" value={detailTask.assignee?.fullName} />
                  <InfoRow icon="🏢" label="Phòng ban" value={detailTask.department?.name} />
                  <InfoRow icon="📅" label="Deadline" value={fmtDate(detailTask.dueDate)} />
                </div>

                {/* Progress – interactive cho mọi role */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>
                      <AppIcon symbol="📊" /> Tiến độ: <span style={{ color: localProgress === 100 ? '#059669' : '#2563eb' }}>{editingProgress ? localProgress : detailTask.progress}%</span>
                    </span>
                    {!editingProgress ? (
                      <button
                        className="btn btn-secondary"
                        style={{ fontSize: 11, padding: '2px 8px' }}
                        onClick={() => { setLocalProgress(detailTask.progress || 0); setEditingProgress(true) }}
                      >Cập nhật</button>
                    ) : (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button className="btn btn-secondary" style={{ fontSize: 11, padding: '2px 8px' }} onClick={() => setEditingProgress(false)}>Hủy</button>
                        <button className="btn btn-primary"   style={{ fontSize: 11, padding: '2px 8px' }} onClick={handleProgressSave}><AppIcon symbol="💾" /> Lưu</button>
                      </div>
                    )}
                  </div>

                  {/* Progress bar */}
                  <div style={{ height: 8, background: 'var(--border)', borderRadius: 4, overflow: 'hidden', marginBottom: editingProgress ? 8 : 0 }}>
                    <div style={{
                      width: (editingProgress ? localProgress : detailTask.progress) + '%',
                      height: '100%',
                      background: localProgress === 100 ? '#059669' : 'var(--accent)',
                      transition: 'width .2s',
                    }} />
                  </div>

                  {/* Slider – chỉ hiện khi đang chỉnh sửa */}
                  {editingProgress && (
                    <input
                      type="range" min={0} max={100} step={5}
                      value={localProgress}
                      onChange={e => setLocalProgress(Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#2563eb', cursor: 'pointer' }}
                    />
                  )}

                  {/* Nút nhanh 0/25/50/75/100 */}
                  {editingProgress && (
                    <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                      {[0, 25, 50, 75, 100].map(v => (
                        <button key={v}
                          onClick={() => setLocalProgress(v)}
                          style={{
                            flex: 1, padding: '3px 0', fontSize: 11, cursor: 'pointer',
                            border: `1px solid ${localProgress === v ? '#2563eb' : 'var(--border)'}`,
                            borderRadius: 4,
                            background: localProgress === v ? '#2563eb' : 'var(--surface-2)',
                            color: localProgress === v ? '#fff' : 'var(--text-muted)',
                          }}
                        >{v}%</button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Description */}
                {detailTask.description && (
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Mô tả</div>
                    <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>{detailTask.description}</div>
                  </div>
                )}

                {/* Chuyển trạng thái – mọi role đều thấy, CHUYEN_VIEN chỉ có IN_PROGRESS/REVIEW/DONE */}
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}><AppIcon symbol="🔄" /> Cập nhật trạng thái</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {COLUMNS
                      .filter(c => c.key !== detailTask.status)
                      // Chuyên viên không thể đặt lại thành NEW hoặc CANCELLED
                      .filter(c => isManager() || !['NEW', 'CANCELLED', 'DONE'].includes(c.key))
                      .map(c => (
                        <button key={c.key}
                          className="btn btn-secondary"
                          style={{ fontSize: 12, padding: '5px 12px', borderColor: c.color, color: c.color }}
                          onClick={async () => {
                            await moveStatus(detailTask.id, c.key)
                            const updated = { ...detailTask, status: c.key as TaskStatus }
                            setDetailTask(updated)
                            setTasks(prev => prev.map(t => t.id === detailTask.id ? updated : t))
                          }}
                        >→ {c.label}</button>
                      ))}
                  </div>
                </div>

                {/* Actions – chỉ Manager */}
                {isManager() && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-primary" style={{ flex: 1, fontSize: 13 }} onClick={() => openEdit(detailTask)}><AppIcon symbol="✏️" /> Chỉnh sửa</button>
                    <button
                      className="btn btn-secondary"
                      style={{ fontSize: 13, borderColor: '#dc2626', color: '#dc2626' }}
                      title="Hủy công việc (vẫn lưu trong hệ thống)"
                      onClick={() => handleDelete(detailTask.id)}
                    ><AppIcon symbol="🚫" /> Hủy task</button>
                  </div>
                )}

                {/* Comments */}
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
                    <AppIcon symbol="💬" /> Bình luận {comments.length > 0 && `(${comments.length})`}
                  </div>
                  {loadingCmt ? (
                    <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Đang tải...</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {comments.map(c => (
                        <div key={c.id} style={{
                          background: 'var(--surface-2)',
                          borderRadius: 8, padding: '8px 10px',
                          fontSize: 13,
                        }}>
                          <div style={{ fontWeight: 600, marginBottom: 2 }}>{c.author.fullName}</div>
                          <div style={{ color: 'var(--text-muted)', lineHeight: 1.5 }}>{c.content}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                            {new Date(c.createdAt).toLocaleString('vi-VN')}
                          </div>
                        </div>
                      ))}
                      {comments.length === 0 && (
                        <div style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '8px 0' }}>Chưa có bình luận</div>
                      )}
                    </div>
                  )}

                  {/* Add comment */}
                  <div style={{ marginTop: 10, display: 'flex', gap: 6 }}>
                    <input
                      style={{
                        flex: 1, padding: '7px 10px', fontSize: 13,
                        border: '1px solid var(--border)', borderRadius: 8,
                        background: 'var(--surface-2)', color: 'var(--text)',
                        outline: 'none',
                      }}
                      placeholder="Thêm bình luận..."
                      value={newComment}
                      onChange={e => setNewComment(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && submitComment()}
                    />
                    <button className="btn btn-primary" style={{ fontSize: 13, padding: '7px 12px' }} onClick={submitComment}>Gửi</button>
                  </div>
                </div>

              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL TẠO / SỬA TASK */}
      {showModal && (
        <Modal title={<>
              {editTask ? "Chỉnh sửa công việc" : "Tạo công việc mới"}
            </>} onClose={() => setShowModal(false)} busy={saving}>


            {formError && <div role="alert" className="form-error">{formError}</div>}
            <form id="task-form" onSubmit={event => { event.preventDefault(); handleSave() }} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

              {/* Tiêu đề */}
              <div>
                <label htmlFor="taskspage-field-1" className="form-label">Tiêu đề <span style={{ color: '#dc2626' }}>*</span></label>
                <input id="taskspage-field-1" className="form-control" placeholder="Nhập tiêu đề công việc..."
                  value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
              </div>

              {/* Mô tả */}
              <div>
                <label htmlFor="taskspage-field-2" className="form-label">Mô tả</label>
                <textarea id="taskspage-field-2" className="form-control" placeholder="Mô tả chi tiết công việc..." rows={3}
                  style={{ resize: 'vertical' }}
                  value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              </div>

              {/* Row: Ưu tiên + Trạng thái */}
              <h3 className="form-section-title">Phân loại và phân công</h3>
              <div className="form-grid">
                <div>
                  <label htmlFor="taskspage-field-3" className="form-label">Mức độ ưu tiên</label>
                  <select id="taskspage-field-3" className="form-control" value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value as Priority })}>
                    <option value="LOW">Thấp</option>
                    <option value="MEDIUM">Trung bình</option>
                    <option value="HIGH">Cao</option>
                    <option value="URGENT">Khẩn cấp</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="taskspage-field-4" className="form-label">Trạng thái</label>
                  <select id="taskspage-field-4" className="form-control" value={form.status} onChange={e => setForm({ ...form, status: e.target.value as TaskStatus })}>
                    <option value="NEW">Mới</option>
                    <option value="IN_PROGRESS">Đang làm</option>
                    <option value="REVIEW">Chờ duyệt</option>
                    <option value="DONE">Hoàn thành</option>
                    <option value="CANCELLED">Đã hủy</option>
                  </select>
                </div>
              </div>

              {/* Row: Người giao + Người nhận */}
              <div className="form-grid">
                <div>
                  <label htmlFor="taskspage-field-5" className="form-label">Người giao <span style={{ color: '#dc2626' }}>*</span></label>
                  <select id="taskspage-field-5" className="form-control" value={form.creatorId} onChange={e => setForm({ ...form, creatorId: e.target.value })}>
                    <option value="">— Chọn —</option>
                    {employees.map(e => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="taskspage-field-6" className="form-label">Người nhận</label>
                  <select id="taskspage-field-6" className="form-control" value={form.assigneeId} onChange={e => setForm({ ...form, assigneeId: e.target.value })}>
                    <option value="">— Chọn —</option>
                    {employees.map(e => <option key={e.id} value={e.id}>{e.fullName}</option>)}
                  </select>
                </div>
              </div>

              {/* Phòng ban */}
              <div>
                <label htmlFor="taskspage-field-7" className="form-label">Phòng ban</label>
                <select id="taskspage-field-7" className="form-control" value={form.departmentId} onChange={e => setForm({ ...form, departmentId: e.target.value })}>
                  <option value="">— Chọn phòng ban —</option>
                  {departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>

              {/* Row: Ngày bắt đầu + Deadline */}
              <h3 className="form-section-title">Thời gian và tiến độ</h3>
              <div className="form-grid">
                <div>
                  <label htmlFor="taskspage-field-8" className="form-label">Ngày bắt đầu</label>
                  <input id="taskspage-field-8" type="date" className="form-control"
                    value={form.startDate} onChange={e => setForm({ ...form, startDate: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="taskspage-field-9" className="form-label">Hạn hoàn thành</label>
                  <input id="taskspage-field-9" type="date" className="form-control"
                    value={form.dueDate} onChange={e => setForm({ ...form, dueDate: e.target.value })} />
                </div>
              </div>

              {/* Tiến độ */}
              <div>
                <label htmlFor="taskspage-field-10" className="form-label">Tiến độ: {form.progress}%</label>
                <input id="taskspage-field-10" type="range" min={0} max={100} step={5}
                  style={{ width: '100%', cursor: 'pointer' }}
                  value={form.progress} onChange={e => setForm({ ...form, progress: Number(e.target.value) })} />
              </div>

            </form>

            {/* Actions */}
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowModal(false)} disabled={saving}>Hủy</button>
              <button className="btn btn-primary" form="task-form" type="submit" disabled={saving}>
                {saving ? "Đang lưu..." : (editTask ? "Cập nhật" : "Tạo công việc")}
              </button>
            </div>
          </Modal>
      )}
    </div>
  )
}

// Sub-components

function TaskCard({ task, onOpen, onEdit, onDelete, onMove, columns }: {
  task: Task
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
  onMove: (id: number, s: TaskStatus) => void
  columns: typeof COLUMNS
}) {
  const p = PRIORITY_MAP[task.priority]
  const over = isOverdue(task)

  return (
    <div
      className="task-card"
      role="button"
      tabIndex={0}
      aria-label={`Xem công việc ${task.title}`}
      onKeyDown={event => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault(); onOpen()
        }
      }}
      style={{
        background: 'var(--bg)',
        border: `1px solid ${over ? '#fca5a5' : 'var(--border)'}`,
        borderRadius: 10,
        padding: '10px 12px',
        cursor: 'pointer',
        transition: 'box-shadow .2s, transform .2s',
      }}
      onClick={onOpen}
      onMouseEnter={e => {
        (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 16px rgba(0,0,0,.12)'
          ; (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)'
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLElement).style.boxShadow = 'none'
          ; (e.currentTarget as HTMLElement).style.transform = 'none'
      }}
    >
      {/* Priority + overdue */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 6 }}>
        <span style={{
          fontSize: 11, fontWeight: 600, padding: '1px 7px', borderRadius: 20,
          color: p.color, background: p.bg,
        }}>{p.label}</span>
        {over && <span style={{ fontSize: 11, color: '#dc2626', fontWeight: 600 }}><AppIcon symbol="⚠️" /> Quá hạn</span>}
      </div>

      {/* Title */}
      <div className="task-card-title" style={{ fontWeight: 600, fontSize: 13, lineHeight: 1.4, marginBottom: 8 }}>
        {task.title}
      </div>

      {/* Progress bar */}
      {task.progress > 0 && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ height: 4, background: 'var(--border)', borderRadius: 2, overflow: 'hidden' }}>
            <div style={{ width: task.progress + '%', height: '100%', background: '#10b981' }} />
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, textAlign: 'right' }}>{task.progress}%</div>
        </div>
      )}

      {/* Meta */}
      <div className="task-meta" style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
        <span><AppIcon symbol="🙋" /> {task.assignee?.fullName || 'Chưa giao'}</span>
        {task.dueDate && <span style={{ color: over ? '#dc2626' : undefined }}><AppIcon symbol="📅" /> {fmtDate(task.dueDate)}</span>}
      </div>

      {/* Action buttons */}
      {isManager() && <div style={{ display: 'flex', gap: 4, marginTop: 12, justifyContent: 'flex-end' }} onClick={e => e.stopPropagation()}>
        <button className="btn btn-secondary btn-icon btn-sm" title="Sửa" onClick={onEdit}><AppIcon symbol="✏️" /></button>
        <button className="btn btn-secondary btn-icon btn-sm" title="Hủy công việc" onClick={onDelete}><AppIcon symbol="🚫" /></button>
      </div>}
    </div>
  )
}

function StatusBadge({ status }: { status: TaskStatus }) {
  const map: Record<TaskStatus, { label: string; color: string; bg: string }> = {
    NEW: { label: 'Mới', color: '#2563eb', bg: '#eff6ff' },
    IN_PROGRESS: { label: 'Đang làm', color: '#d97706', bg: '#fef3c7' },
    REVIEW: { label: 'Chờ duyệt', color: '#0f766e', bg: '#f0fdfa' },
    DONE: { label: 'Hoàn thành', color: '#059669', bg: '#d1fae5' },
    CANCELLED: { label: 'Đã hủy', color: '#64748b', bg: '#f1f5f9' },
    OVERDUE: { label: 'Quá hạn', color: '#dc2626', bg: '#fee2e2' },
  }
  const s = map[status] || map.NEW
  return (
    <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, color: s.color, background: s.bg }}>
      {s.label}
    </span>
  )
}

function InfoRow({ icon, label, value }: { icon: string; label: string; value?: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}><AppIcon symbol={icon} /> {label}</div>
      <div style={{ fontWeight: 500, fontSize: 13 }}>{value || '—'}</div>
    </div>
  )
}
