import { useEffect, useState } from 'react'
import { Plus, Calculator, FileDown } from 'lucide-react'
import { kpiApi, reportApi, downloadBlob } from '../services/api'
import Modal from '../components/Modal'
import toast from 'react-hot-toast'

const number = (v: number | null) => (v == null ? 'Chưa có dữ liệu' : Number(v).toFixed(1))
const ranks: Record<string, string> = { EXCELLENT: 'Cao', GOOD: 'Khá', AVERAGE: 'Trung bình', POOR: 'Cần cải thiện' }
export default function KpiPage() {
  const admin = JSON.parse(localStorage.getItem('user') || '{}').role === 'ADMIN'
  const [periods, setPeriods] = useState<any[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [scores, setScores] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState({ name: '', startDate: '', endDate: '', periodType: 'MONTHLY' })
  const current = periods.find((p) => p.id === selected)
  const message = (e: any) => e.response?.data?.message || e.response?.data?.error || 'Không thể tải dữ liệu KPI'
  const loadPeriods = async () => {
    const r = await kpiApi.getPeriods()
    setPeriods(r.data)
    setSelected((s) => s ?? r.data[0]?.id ?? null)
  }
  useEffect(() => {
    loadPeriods().catch((e) => setError(message(e)))
  }, [])
  useEffect(() => {
    if (!selected) {
      setScores([])
      return
    }
    let active = true
    setLoading(true)
    setError('')
    kpiApi
      .getScores(selected)
      .then((r) => {
        if (active) setScores(r.data)
      })
      .catch((e) => {
        if (active) setError(message(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [selected])
  const run = async (action: () => Promise<any>) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">KPI nội bộ</h1>
          <p className="page-subtitle">Theo dõi chuyên cần và kết quả công việc trong phạm vi được phân quyền</p>
        </div>
        {admin && (
          <button
            className="btn btn-primary"
            onClick={() => {
              setModal(true)
              setError('')
            }}
          >
            <Plus size={16} /> Tạo kỳ theo dõi
          </button>
        )}
      </div>
      <div className="card kpi-policy">
        <strong>Công thức: chuyên cần 30% + công việc 70%</strong>
        <p>
          Chỉ tính ngày đã kết thúc, từ thứ Hai đến thứ Sáu. Nghỉ có phép được loại khỏi số ngày phải làm. Công việc
          tính theo hạn hoàn thành trong kỳ; việc bị hủy không tính.
        </p>
        <p>
          Không có công việc đến hạn hoặc chưa có ngày công hợp lệ: thành phần đó để trống, tổng được chuẩn hóa theo
          thành phần có dữ liệu. Đây là chỉ số nội bộ, không thay thế đánh giá, xếp loại công chức chính thức.
        </p>
      </div>
      {error && !modal && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="calendar-toolbar card">
        <label>
          Kỳ theo dõi
          <select className="form-input" value={selected ?? ''} onChange={(e) => setSelected(Number(e.target.value))}>
            <option value="" disabled>
              Chọn kỳ
            </option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.startDate} – {p.endDate})
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2" style={{ flexWrap: 'wrap' }}>
          {current && (
            <>
              <span className="day-status">{current.status === 'CLOSED' ? 'Đã đóng' : 'Đang theo dõi'}</span>
              <button
                disabled={busy}
                className="btn btn-secondary"
                onClick={() =>
                  run(async () => {
                    const r = await reportApi.exportKpiPdf(current.id)
                    downloadBlob(r.data, 'KPI-noi-bo.pdf')
                  })
                }
              >
                <FileDown size={16} /> Xuất PDF
              </button>
              {admin && (
                <>
                  <button
                    disabled={busy || current.status === 'CLOSED'}
                    className="btn btn-primary"
                    onClick={() =>
                      run(async () => {
                        const r = await kpiApi.calculateAll(current.id)
                        toast.success(r.data.message)
                        const s = await kpiApi.getScores(current.id)
                        setScores(s.data)
                        await loadPeriods()
                      })
                    }
                  >
                    <Calculator size={16} /> Tính lại
                  </button>
                  <button
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await kpiApi.updatePeriodStatus(current.id, current.status === 'CLOSED' ? 'OPEN' : 'CLOSED')
                        await loadPeriods()
                      })
                    }
                  >
                    {current.status === 'CLOSED' ? 'Mở lại kỳ' : 'Đóng kỳ'}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
      <div className="table-wrapper">
        <table className="kpi-results">
          <thead>
            <tr>
              <th>Nhân viên</th>
              <th>Chuyên cần · 30%</th>
              <th>Công việc · 70%</th>
              <th>Tổng nội bộ</th>
              <th>Mức chỉ số</th>
              <th>Cập nhật</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6}>Đang tải…</td>
              </tr>
            ) : scores.length === 0 ? (
              <tr>
                <td colSpan={6}>Chưa có kết quả. Quản trị viên có thể tính khi kỳ đã có ngày kết thúc.</td>
              </tr>
            ) : (
              scores.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.employee.fullName}</strong>
                    <small>{s.employee.employeeCode}</small>
                  </td>
                  <td>{number(s.attendanceScore)}</td>
                  <td>{number(s.taskScore)}</td>
                  <td>
                    <strong>{number(s.totalScore)}</strong>
                  </td>
                  <td>{s.formulaVersion === 2 ? ranks[s.rank] || 'Chưa đủ dữ liệu' : 'Kết quả công thức cũ'}</td>
                  <td>
                    {s.calculatedAt?.replace('T', ' ').slice(0, 16)}
                    {s.formulaVersion !== 2 && <small>Cần tính lại để dùng công thức mới</small>}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="form-hint">
        Chuyên cần: có đủ lượt vào/ra được 60 điểm/ngày, đúng giờ và không về sớm thêm 40 điểm; thiếu lượt ra chỉ ghi
        nhận 30 điểm nếu có lượt vào. Công việc: tỷ lệ hoàn thành đúng hạn trên cùng tập công việc đến hạn. Điều chỉnh
        chấm công hoặc duyệt nghỉ cần tính lại KPI; kỳ đã đóng giữ kết quả cho đến khi được mở lại.
      </p>
      {modal && (
        <Modal title="Tạo kỳ theo dõi KPI" onClose={() => setModal(false)} busy={busy}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              run(async () => {
                const r = await kpiApi.createPeriod(form)
                await loadPeriods()
                setSelected(r.data.id)
                setModal(false)
                toast.success('Đã tạo kỳ')
              })
            }}
          >
            <label>
              Tên kỳ *
              <input
                className="form-input"
                required
                maxLength={100}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <div className="form-grid">
              <label>
                Từ ngày *
                <input
                  className="form-input"
                  required
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                />
              </label>
              <label>
                Đến ngày *
                <input
                  className="form-input"
                  required
                  type="date"
                  min={form.startDate}
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                />
              </label>
            </div>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setModal(false)}>
                Hủy
              </button>
              <button className="btn btn-primary" disabled={busy}>
                Tạo kỳ
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
