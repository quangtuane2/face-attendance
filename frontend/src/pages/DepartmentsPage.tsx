import { useEffect, useState } from 'react'
import { Building2, Pencil, Users } from 'lucide-react'
import api, { departmentApi } from '../services/api'
import Modal from '../components/Modal'
import toast from 'react-hot-toast'

type Member = {
  id: number
  employeeCode: string
  fullName: string
  role: string
  workArea: string | null
  shift: string
}
type Team = { id: number; name: string; description: string; members: Member[] }
export default function DepartmentsPage() {
  const admin = JSON.parse(localStorage.getItem('user') || '{}').role === 'ADMIN'
  const [teams, setTeams] = useState<Team[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<Team | null>(null)
  const load = async () => {
    setLoading(true)
    try {
      const r = await api.get<Team[]>('/departments/roster')
      setTeams(r.data)
    } catch (e: any) {
      setError(e.response?.data?.message || 'Không tải được cơ cấu phòng ban')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    load()
  }, [])
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Phòng ban & nhân sự</h1>
        </div>
        {admin && teams.length !== 3 && (
          <button
            disabled={busy}
            className="btn btn-secondary"
            onClick={async () => {
              setBusy(true)
              try {
                const r = await api.post('/departments/standardize')
                toast.success(r.data.message)
                await load()
              } catch (e: any) {
                setError(e.response?.data?.message || 'Không thể chuẩn hóa')
              } finally {
                setBusy(false)
              }
            }}
          >
            Áp dụng cơ cấu 3 phòng
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {loading ? (
        <p>Đang tải…</p>
      ) : (
        <div className="department-roster">
          {teams.map((team) => (
            <section className="card team-card" key={team.id}>
              <header>
                <div className="team-icon">
                  <Building2 size={24} />
                </div>
                <div>
                  <h2>{team.name}</h2>
                  <p>{team.description}</p>
                </div>
                {admin && (
                  <button
                    className="btn btn-secondary btn-icon"
                    aria-label={`Sửa ${team.name}`}
                    onClick={() => {
                      setEdit(team)
                      setError('')
                    }}
                  >
                    <Pencil size={16} />
                  </button>
                )}
              </header>
              <div className="team-count">
                <Users size={16} /> {team.members.length} nhân sự
              </div>
              {team.members.length === 0 ? (
                <p className="form-hint">Chưa phân công nhân sự. Cập nhật phòng ban trong hồ sơ nhân viên.</p>
              ) : (
                team.members.map((m) => (
                  <div className="team-member" key={m.id}>
                    <div className="avatar-circle">{m.fullName.charAt(0)}</div>
                    <div>
                      <strong>{m.fullName}</strong>
                      <small>
                        {m.employeeCode} · {m.role}
                      </small>
                      {m.workArea && <small>Lĩnh vực: {m.workArea}</small>}
                      <small>{m.shift}</small>
                    </div>
                  </div>
                ))
              )}
            </section>
          ))}
        </div>
      )}
      {edit && (
        <Modal title="Thông tin phòng ban" onClose={() => setEdit(null)} busy={busy}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              try {
                await departmentApi.update(edit.id, { name: edit.name, description: edit.description })
                setEdit(null)
                await load()
                toast.success('Đã lưu')
              } catch (e: any) {
                setError(e.response?.data?.message || 'Không thể lưu')
              } finally {
                setBusy(false)
              }
            }}
          >
            <label>
              Tên phòng *
              <input
                required
                maxLength={100}
                className="form-input"
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </label>
            <label>
              Lĩnh vực phụ trách
              <textarea
                className="form-input"
                maxLength={255}
                rows={3}
                value={edit.description}
                onChange={(e) => setEdit({ ...edit, description: e.target.value })}
              />
            </label>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setEdit(null)}>
                Hủy
              </button>
              <button disabled={busy} className="btn btn-primary">
                Lưu
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
