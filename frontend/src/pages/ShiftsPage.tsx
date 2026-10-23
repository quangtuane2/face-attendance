import Modal from '../components/Modal'
import AppIcon from '../components/AppIcon'
import { useEffect, useState } from 'react'
import { shiftApi } from '../services/api'
import toast from 'react-hot-toast'

export default function ShiftsPage() {
  const [shifts, setShifts] = useState<any[]>([])
  const [showModal, setShowModal] = useState(false)
  const [editTarget, setEditTarget] = useState<any>(null)
  const [form, setForm] = useState({ name: '', checkInTime: '07:30', checkOutTime: '17:30', lateToleranceMinutes: 0, breakStart: '11:30', breakEnd: '13:30' })

  const load = () => shiftApi.getAll().then(r => setShifts(r.data))
  useEffect(() => { load() }, [])

  const openCreate = () => {
    setEditTarget(null)
    setForm({ name: '', checkInTime: '07:30', checkOutTime: '17:30', lateToleranceMinutes: 0, breakStart: '11:30', breakEnd: '13:30' })
    setShowModal(true)
  }
  const openEdit = (s: any) => {
    setEditTarget(s)
    setForm({ name: s.name, checkInTime: s.checkInTime, checkOutTime: s.checkOutTime, lateToleranceMinutes: s.lateToleranceMinutes, breakStart: s.breakStart || '', breakEnd: s.breakEnd || '' })
    setShowModal(true)
  }
  const handleSubmit = async () => {
    try {
      if (editTarget) { await shiftApi.update(editTarget.id, { ...form, breakStart: form.breakStart || null, breakEnd: form.breakEnd || null }); toast.success('Cập nhật ca thành công') }
      else { await shiftApi.create({ ...form, breakStart: form.breakStart || null, breakEnd: form.breakEnd || null }); toast.success('Thêm ca mới thành công') }
      setShowModal(false); load()
    } catch (e: any) { toast.error(e.response?.data?.message || 'Có lỗi xảy ra') }
  }
  const handleDelete = async (id: number) => {
    if (!confirm('Xóa ca làm việc này?')) return
    try { await shiftApi.delete(id); toast.success('Đã xóa'); load() }
    catch { toast.error('Không thể xóa (có nhân viên đang dùng ca này)') }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Cấu hình ca làm việc</h1>
          <p className="page-subtitle">Thứ Hai–thứ Sáu · Một lượt vào và một lượt ra mỗi ngày</p>
        </div>
        <button id="btn-add-shift" className="btn btn-primary" onClick={openCreate}><AppIcon symbol="➕" /> Thêm ca mới</button>
      </div>

      <p className="form-hint">Với nhân sự làm cả ngày, chọn ca hành chính có nghỉ trưa. Ca sáng/chiều chỉ dành cho người thực sự làm nửa ngày. Thay đổi ca áp dụng từ ngày làm việc kế tiếp cho nhân viên đang dùng ca. Giờ ca do cơ quan cấu hình; không tự coi về muộn là làm thêm.</p>
      <div className="grid-3">
        {shifts.map((s: any) => (
          <div key={s.id} className="card" style={{ position: 'relative' }}>
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'var(--accent)', borderRadius: '12px 12px 0 0' }} />
            <h3 className="font-bold" style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>{s.name}</h3>
            <div className="flex flex-col gap-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted">🟢 Giờ vào:</span>
                <span className="font-semibold text-success">{s.checkInTime?.substring(0,5)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted">🔴 Giờ ra:</span>
                <span className="font-semibold text-danger">{s.checkOutTime?.substring(0,5)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted">⏱ Cho phép trễ:</span>
                <span className="font-semibold">{s.lateToleranceMinutes} phút</span>
              </div>
            </div>
            {s.breakStart && <p className="form-hint">Nghỉ trưa: {s.breakStart.slice(0,5)} – {s.breakEnd?.slice(0,5)}</p>}
            <div className="flex gap-2 mt-4">
              <button className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={() => openEdit(s)}><AppIcon symbol="✏️" /> Sửa</button>
              <button aria-label="Xóa" className="btn btn-danger btn-sm" onClick={() => handleDelete(s.id)}><AppIcon symbol="🗑️" /></button>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <Modal title={<>{editTarget ? "Sửa ca làm việc" : "Thêm ca làm việc"}</>} onClose={() => setShowModal(false)}>

            <div className="flex flex-col gap-4">
              <div className="form-group">
                <label htmlFor="shiftspage-field-1" className="form-label">Tên ca *</label>
                <input id="shiftspage-field-1" className="form-input" placeholder="Ca hành chính" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="grid-2">
                <div className="form-group">
                  <label htmlFor="shiftspage-field-2" className="form-label">Giờ vào *</label>
                  <input id="shiftspage-field-2" type="time" className="form-input" value={form.checkInTime} onChange={e => setForm(f => ({ ...f, checkInTime: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label htmlFor="shiftspage-field-3" className="form-label">Giờ ra *</label>
                  <input id="shiftspage-field-3" type="time" className="form-input" value={form.checkOutTime} onChange={e => setForm(f => ({ ...f, checkOutTime: e.target.value }))} />
                </div>
              </div>
              <div className="form-grid"><label>Nghỉ trưa từ<input type="time" className="form-input" value={form.breakStart} onChange={e=>setForm({...form,breakStart:e.target.value})}/></label><label>Đến<input type="time" className="form-input" value={form.breakEnd} onChange={e=>setForm({...form,breakEnd:e.target.value})}/></label></div>
              <div className="form-group">
                <label htmlFor="shiftspage-field-4" className="form-label">Thời gian cho phép trễ (phút)</label>
                <input id="shiftspage-field-4" type="number" className="form-input" min={0} max={60} value={form.lateToleranceMinutes} onChange={e => setForm(f => ({ ...f, lateToleranceMinutes: Number(e.target.value) }))} />
              </div>
              <div className="flex gap-3" style={{ justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary" onClick={() => setShowModal(false)}>Hủy</button>
                <button id="btn-save-shift" className="btn btn-primary" onClick={handleSubmit}>
                  {editTarget ? "Lưu thay đổi" : "Tạo ca"}
                </button>
              </div>
            </div>
          </Modal>
      )}
    </div>
  )
}
