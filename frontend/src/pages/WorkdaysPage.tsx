import { useEffect, useState } from 'react'
import { addDays, format, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight, CalendarDays, Plus, History } from 'lucide-react'
import api from '../services/api'
import Modal from '../components/Modal'
import AttendanceLogsPage from './AttendanceLogsPage'
import toast from 'react-hot-toast'

type Day = {
  date: string
  status: string
  checkIn: string | null
  checkOut: string | null
  late: boolean
  earlyLeave: boolean
  lateDeparture: boolean
  reason: string
  source: string
}
type Row = {
  employeeId: number
  employeeCode: string
  fullName: string
  department: string
  shift: string
  days: Day[]
}
type Leave = {
  id: number
  employee: { id: number; fullName: string }
  startDate: string
  endDate: string
  reason: string
  status: string
  reviewedBy?: string
  reviewNote?: string
}
const labels: Record<string, string> = {
  PRESENT: 'Có mặt',
  LATE: 'Đi trễ',
  ABSENT: 'Vắng',
  EXCUSED_ABSENCE: 'Nghỉ có phép',
  INCOMPLETE: 'Thiếu lượt',
  PENDING: 'Chưa chấm công',
  UPCOMING: 'Chưa đến ngày',
  NO_SHIFT: 'Chưa phân ca',
  NOT_EMPLOYED: 'Chưa có hồ sơ',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã rút'
}
const dateLabel = (value: string) => format(new Date(value + 'T00:00:00'), 'dd/MM/yyyy')
const errorMessage = (e: any) =>
  e.response?.data?.message || e.response?.data?.error || 'Không thể thực hiện. Vui lòng thử lại.'

export default function WorkdaysPage() {
  const user = JSON.parse(localStorage.getItem('user') || '{}')
  const admin = user.role === 'ADMIN'
  const [week, setWeek] = useState(startOfWeek(new Date(), { weekStartsOn: 1 }))
  const [tab, setTab] = useState<'calendar' | 'leaves' | 'logs'>('calendar')
  const [rows, setRows] = useState<Row[]>([])
  const [leaves, setLeaves] = useState<Leave[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [department, setDepartment] = useState('')
  const [selected, setSelected] = useState<{ row: Row; day: Day } | null>(null)
  const [history, setHistory] = useState<any[]>([])
  const [correction, setCorrection] = useState({ status: 'PRESENT', checkIn: '', checkOut: '', reason: '' })
  const [showLeave, setShowLeave] = useState(false)
  const [leaveForm, setLeaveForm] = useState({
    startDate: format(new Date(), 'yyyy-MM-dd'),
    endDate: format(new Date(), 'yyyy-MM-dd'),
    reason: ''
  })
  const [decision, setDecision] = useState<{ leave: Leave; status: string; note: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  // đổi addDays(week, 5) về addDays(week, 4) sau demo để bỏ Thứ 7
  const from = format(week, 'yyyy-MM-dd'),
    to = format(addDays(week, 5), 'yyyy-MM-dd')
  const load = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [calendar, requests] = await Promise.all([
        api.get<Row[]>('/workdays/calendar', { params: { from, to } }),
        api.get<Leave[]>('/workdays/leaves')
      ])
      setRows(calendar.data)
      setLeaves(requests.data)
    } catch (e) {
      setLoadError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    Promise.all([api.get<Row[]>('/workdays/calendar', { params: { from, to } }), api.get<Leave[]>('/workdays/leaves')])
      .then(([c, l]) => {
        if (active) {
          setRows(c.data)
          setLeaves(l.data)
        }
      })
      .catch((e) => {
        if (active) setLoadError(errorMessage(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [from, to])
  const openDay = async (row: Row, day: Day) => {
    setSelected({ row, day })
    setFormError('')
    setHistory([])
    setCorrection({
      status: ['ABSENT', 'EXCUSED_ABSENCE'].includes(day.status) ? day.status : 'PRESENT',
      checkIn: day.checkIn?.slice(0, 5) || '',
      checkOut: day.checkOut?.slice(0, 5) || '',
      reason: ''
    })
    if (admin)
      try {
        const r = await api.get('/workdays/adjustments', { params: { employeeId: row.employeeId, date: day.date } })
        setHistory(r.data)
      } catch (e) {
        setFormError(errorMessage(e))
      }
  }
  const save = async (action: () => Promise<any>, close: () => void) => {
    setBusy(true)
    setFormError('')
    try {
      await action()
      close()
      toast.success('Đã lưu')
      await load()
    } catch (e) {
      setFormError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const shown = rows.filter((r) => !department || r.department === department)
  const canCorrect =
    selected && admin && selected.day.date <= format(new Date(), 'yyyy-MM-dd') && selected.day.status !== 'NOT_EMPLOYED'
  return (
    <div className="workdays-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Chấm công & nghỉ phép</h1>
          <p className="page-subtitle">
            Lịch làm việc thứ Hai–thứ Sáu ·{' '}
            {admin ? 'Toàn cơ quan' : user.role === 'CHUYEN_VIEN' ? 'Hồ sơ của bạn' : 'Phạm vi phòng ban'}
          </p>
        </div>
        {user.employeeId && (
          <button
            className="btn btn-primary"
            onClick={() => {
              setShowLeave(true)
              setFormError('')
            }}
          >
            <Plus size={16} /> Khai báo vắng
          </button>
        )}
      </div>
      <div className="workday-tabs" role="tablist" aria-label="Chấm công">
        <button
          role="tab"
          aria-selected={tab === 'calendar'}
          className={`btn ${tab === 'calendar' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setTab('calendar')}
        >
          <CalendarDays size={16} /> Lịch tuần
        </button>
        <button
          role="tab"
          aria-selected={tab === 'leaves'}
          className={`btn ${tab === 'leaves' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setTab('leaves')}
        >
          Đơn nghỉ ({leaves.filter((l) => l.status === 'PENDING').length} chờ duyệt)
        </button>
        <button
          role="tab"
          aria-selected={tab === 'logs'}
          className={`btn ${tab === 'logs' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setTab('logs')}
        >
          <History size={16} /> Lượt nhận diện gốc
        </button>
      </div>
      {tab === 'logs' ? (
        <AttendanceLogsPage />
      ) : (
        <>
          {loadError && (
            <div role="alert" className="form-error">
              {loadError}{' '}
              <button className="btn btn-secondary" onClick={load}>
                Thử lại
              </button>
            </div>
          )}
          {tab === 'calendar' && (
            <>
              <div className="card calendar-toolbar">
                <div className="flex items-center gap-2">
                  <button
                    className="btn btn-secondary btn-icon"
                    aria-label="Tuần trước"
                    onClick={() => setWeek(addDays(week, -7))}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <strong>
                    {dateLabel(from)} – {dateLabel(to)}
                  </strong>
                  <button
                    className="btn btn-secondary btn-icon"
                    aria-label="Tuần sau"
                    onClick={() => setWeek(addDays(week, 7))}
                  >
                    <ChevronRight size={18} />
                  </button>
                  <button
                    className="btn btn-secondary"
                    onClick={() => setWeek(startOfWeek(new Date(), { weekStartsOn: 1 }))}
                  >
                    Tuần này
                  </button>
                </div>
                <label className="calendar-dept">
                  Phòng ban
                  <select className="form-input" value={department} onChange={(e) => setDepartment(e.target.value)}>
                    <option value="">Tất cả trong phạm vi</option>
                    {[...new Set(rows.map((r) => r.department))].map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="calendar-legend">
                {['PRESENT', 'LATE', 'INCOMPLETE', 'ABSENT', 'EXCUSED_ABSENCE', 'PENDING'].map((s) => (
                  <span key={s} className={`day-status status-${s.toLowerCase()}`}>
                    {labels[s]}
                  </span>
                ))}
              </div>
              <div className="table-wrapper">
                <table className="attendance-calendar">
                  <thead>
                    <tr>
                      <th>Nhân viên / ca làm việc</th>
                      {/* đổi length: 6 về length: 5 sau demo để bỏ Thứ 7 */}
                      {Array.from({ length: 6 }, (_, i) => (
                        <th key={i}>
                          Thứ {i + 2}
                          <small>{format(addDays(week, i), 'dd/MM')}</small>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={6}>Đang tải lịch…</td>
                      </tr>
                    ) : shown.length === 0 ? (
                      <tr>
                        <td colSpan={6}>
                          Chưa có nhân viên trong phạm vi. Kiểm tra liên kết hồ sơ và phòng ban của tài khoản.
                        </td>
                      </tr>
                    ) : (
                      shown.map((row) => (
                        <tr key={row.employeeId}>
                          <td>
                            <strong>{row.fullName}</strong>
                            <small>{row.department}</small>
                            <small>{row.shift}</small>
                          </td>
                          {row.days.map((day) => (
                            <td key={day.date}>
                              <button
                                className={`calendar-cell status-${day.status.toLowerCase()}`}
                                onClick={() => openDay(row, day)}
                                aria-label={`${row.fullName}, ${dateLabel(day.date)}, ${labels[day.status]}`}
                              >
                                <strong>{labels[day.status]}</strong>
                                <span>
                                  {day.checkIn?.slice(0, 5) || '—'} / {day.checkOut?.slice(0, 5) || '—'}
                                </span>
                                {day.earlyLeave && <small>Về sớm</small>}
                                {day.late && day.status !== 'LATE' && <small>Đi trễ</small>}
                                {day.lateDeparture && <small>Về muộn</small>}
                                {day.source === 'MANUAL' && <small>Đã điều chỉnh</small>}
                              </button>
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <p className="form-hint">
                Bấm vào ô để xem chi tiết{admin ? ' hoặc điều chỉnh' : ''}. Ca bên tên là ca cấu hình hiện tại; lịch cũ
                dùng ca theo ngày hiệu lực. Về muộn chỉ ghi nhận giờ ra, không tự tính làm thêm. Lịch chuẩn chưa cấu
                hình ngày lễ hoặc lịch trực cuối tuần.
              </p>
            </>
          )}
          {tab === 'leaves' && (
            <div className="card">
              <h2 className="section-title">{admin ? 'Tiếp nhận đơn nghỉ' : 'Đơn nghỉ trong phạm vi của bạn'}</h2>
              <p className="form-hint">
                Đơn chờ duyệt chưa được tính là nghỉ có phép. Chỉ quản trị viên xử lý; người gửi có thể rút đơn chờ
                duyệt.
              </p>
              {loading ? (
                <p>Đang tải…</p>
              ) : leaves.length === 0 ? (
                <div className="empty-state">Chưa có đơn nghỉ.</div>
              ) : (
                leaves.map((l) => (
                  <article key={l.id} className="leave-row">
                    <div>
                      <strong>{l.employee.fullName}</strong>
                      <p>
                        {dateLabel(l.startDate)} – {dateLabel(l.endDate)}
                      </p>
                      <p className="leave-reason">{l.reason}</p>
                      {l.reviewNote && (
                        <small>
                          Phản hồi: {l.reviewNote} · {l.reviewedBy}
                        </small>
                      )}
                    </div>
                    <div className="leave-actions">
                      <span className={`day-status status-${l.status.toLowerCase()}`}>
                        {l.status === 'PENDING' ? 'Chờ duyệt' : labels[l.status]}
                      </span>
                      {admin && l.status === 'PENDING' && l.employee.id !== user.employeeId && (
                        <>
                          <button
                            className="btn btn-primary"
                            onClick={() => {
                              setDecision({ leave: l, status: 'APPROVED', note: '' })
                              setFormError('')
                            }}
                          >
                            Duyệt
                          </button>
                          <button
                            className="btn btn-secondary"
                            onClick={() => {
                              setDecision({ leave: l, status: 'REJECTED', note: '' })
                              setFormError('')
                            }}
                          >
                            Từ chối
                          </button>
                        </>
                      )}
                      {l.status === 'PENDING' && l.employee.id === user.employeeId && (
                        <button
                          className="btn btn-secondary"
                          disabled={busy}
                          onClick={() =>
                            save(
                              () => api.post(`/workdays/leaves/${l.id}/cancel`),
                              () => { }
                            )
                          }
                        >
                          Rút đơn
                        </button>
                      )}
                    </div>
                  </article>
                ))
              )}
              {formError && (
                <p role="alert" className="form-error">
                  {formError}
                </p>
              )}
            </div>
          )}
        </>
      )}
      {selected && (
        <Modal
          title={`${selected.row.fullName} · ${dateLabel(selected.day.date)}`}
          onClose={() => setSelected(null)}
          busy={busy}
        >
          <p className="form-hint">
            {selected.row.shift} · {labels[selected.day.status]}
          </p>
          {selected.day.reason && <p className="leave-reason">Lý do: {selected.day.reason}</p>}
          {canCorrect ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                save(
                  () =>
                    api.post('/workdays/adjustments', {
                      employeeId: selected.row.employeeId,
                      date: selected.day.date,
                      ...correction,
                      checkIn: correction.checkIn || null,
                      checkOut: correction.checkOut || null
                    }),
                  () => setSelected(null)
                )
              }}
            >
              <label className="form-label" htmlFor="correction-status">
                Ghi nhận *
              </label>
              <select
                id="correction-status"
                className="form-input"
                value={correction.status}
                onChange={(e) => setCorrection({ ...correction, status: e.target.value })}
              >
                <option value="PRESENT">Có mặt — tính đi trễ/về sớm từ giờ thực tế</option>
                <option value="ABSENT">Vắng không phép</option>
                <option value="EXCUSED_ABSENCE">Vắng có phép</option>
                <option value="RESET">Bỏ điều chỉnh, dùng nhận diện / đơn nghỉ</option>
              </select>
              {correction.status === 'PRESENT' && (
                <div className="form-grid">
                  <label>
                    Giờ vào *
                    <input
                      className="form-input"
                      type="time"
                      required
                      value={correction.checkIn}
                      onChange={(e) => setCorrection({ ...correction, checkIn: e.target.value })}
                    />
                  </label>
                  <label>
                    Giờ ra *
                    <input
                      className="form-input"
                      type="time"
                      required
                      value={correction.checkOut}
                      onChange={(e) => setCorrection({ ...correction, checkOut: e.target.value })}
                    />
                  </label>
                </div>
              )}
              <label className="form-label" htmlFor="correction-reason">
                Lý do điều chỉnh *
              </label>
              <textarea
                id="correction-reason"
                className="form-input"
                required
                maxLength={1000}
                rows={3}
                value={correction.reason}
                onChange={(e) => setCorrection({ ...correction, reason: e.target.value })}
              />
              <p className="form-hint">
                Lưu người thực hiện và thời gian; không sửa lượt nhận diện gốc. Sau điều chỉnh cần tính lại kỳ KPI đang
                mở.
              </p>
              {formError && (
                <p className="form-error" role="alert">
                  {formError}
                </p>
              )}
              <div className="modal-actions">
                <button className="btn btn-secondary" type="button" onClick={() => setSelected(null)}>
                  Đóng
                </button>
                <button className="btn btn-primary" disabled={busy}>
                  Lưu điều chỉnh
                </button>
              </div>
            </form>
          ) : (
            <p>
              Giờ vào: {selected.day.checkIn?.slice(0, 5) || 'Chưa ghi nhận'} · Giờ ra:{' '}
              {selected.day.checkOut?.slice(0, 5) || 'Chưa ghi nhận'}
            </p>
          )}
          {admin && (
            <section className="adjustment-history">
              <h3>Lịch sử điều chỉnh</h3>
              {history.length === 0 ? (
                <p className="form-hint">Chưa có điều chỉnh thủ công.</p>
              ) : (
                history.map((h) => (
                  <div key={h.id}>
                    <strong>{h.status === 'RESET' ? 'Khôi phục dữ liệu gốc' : labels[h.status]}</strong> · {h.actor}
                    <small>
                      {h.recordedAt?.replace('T', ' ')} · {h.checkIn || '—'} / {h.checkOut || '—'}
                    </small>
                    <p>{h.reason}</p>
                  </div>
                ))
              )}
            </section>
          )}
        </Modal>
      )}
      {showLeave && (
        <Modal title="Khai báo vắng / xin nghỉ" onClose={() => setShowLeave(false)} busy={busy}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save(
                () => api.post('/workdays/leaves', leaveForm),
                () => setShowLeave(false)
              )
            }}
          >
            <p className="form-hint">
              Đơn gắn với hồ sơ của bạn. Khoảng nghỉ chỉ tính thứ Hai–thứ Sáu; có thể khai báo bổ sung khi nghỉ đột
              xuất.
            </p>
            <div className="form-grid">
              <label>
                Từ ngày *
                <input
                  className="form-input"
                  type="date"
                  required
                  value={leaveForm.startDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                />
              </label>
              <label>
                Đến ngày *
                <input
                  className="form-input"
                  type="date"
                  required
                  min={leaveForm.startDate}
                  value={leaveForm.endDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                />
              </label>
            </div>
            <label htmlFor="leave-reason" className="form-label">
              Lý do *
            </label>
            <textarea
              id="leave-reason"
              className="form-input"
              rows={4}
              maxLength={1000}
              required
              placeholder="Ví dụ: nghỉ ốm, khám bệnh…"
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
            />
            {formError && (
              <p role="alert" className="form-error">
                {formError}
              </p>
            )}
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setShowLeave(false)}>
                Hủy
              </button>
              <button disabled={busy} className="btn btn-primary">
                Gửi đơn
              </button>
            </div>
          </form>
        </Modal>
      )}
      {decision && (
        <Modal
          title={decision.status === 'APPROVED' ? 'Duyệt đơn nghỉ' : 'Từ chối đơn nghỉ'}
          onClose={() => setDecision(null)}
          busy={busy}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save(
                () =>
                  api.patch(`/workdays/leaves/${decision.leave.id}`, { status: decision.status, note: decision.note }),
                () => setDecision(null)
              )
            }}
          >
            <p>
              {decision.leave.employee.fullName} · {dateLabel(decision.leave.startDate)} –{' '}
              {dateLabel(decision.leave.endDate)}
            </p>
            <label htmlFor="decision-note" className="form-label">
              Phản hồi / căn cứ xử lý *
            </label>
            <textarea
              id="decision-note"
              className="form-input"
              required
              maxLength={1000}
              value={decision.note}
              onChange={(e) => setDecision({ ...decision, note: e.target.value })}
            />
            {formError && (
              <p className="form-error" role="alert">
                {formError}
              </p>
            )}
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setDecision(null)}>
                Hủy
              </button>
              <button className="btn btn-primary" disabled={busy}>
                Xác nhận
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
