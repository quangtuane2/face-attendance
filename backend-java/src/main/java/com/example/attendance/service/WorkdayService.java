package com.example.attendance.service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.FORBIDDEN;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.attendance.entity.AttendanceAdjustment;
import com.example.attendance.entity.CheckType;
import com.example.attendance.entity.Employee;
import com.example.attendance.entity.LeaveRequest;
import com.example.attendance.entity.Shift;
import com.example.attendance.repository.AttendanceAdjustmentRepository;
import com.example.attendance.repository.AttendanceLogRepository;
import com.example.attendance.repository.EmployeeRepository;
import com.example.attendance.repository.LeaveRequestRepository;

@Service
public class WorkdayService {
    public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final EmployeeRepository employees;
    private final AttendanceLogRepository logs;
    private final AttendanceAdjustmentRepository adjustments;
    private final LeaveRequestRepository leaves;
    private final AccessScope access;
    private final ScheduleService schedules;
    public WorkdayService(EmployeeRepository employees, AttendanceLogRepository logs,
            AttendanceAdjustmentRepository adjustments, LeaveRequestRepository leaves, AccessScope access, ScheduleService schedules) {
        this.employees=employees; this.logs=logs; this.adjustments=adjustments; this.leaves=leaves; this.access=access; this.schedules=schedules;
    }
    public record Day(LocalDate date, String status, LocalTime checkIn, LocalTime checkOut,
                      boolean late, boolean earlyLeave, boolean lateDeparture, String reason, String source) {}
    public record Row(Long employeeId, String employeeCode, String fullName, String department, String shift, List<Day> days) {}
    public record Correction(Long employeeId, LocalDate date, String status, LocalTime checkIn, LocalTime checkOut, String reason) {}
    public record LeaveInput(LocalDate startDate, LocalDate endDate, String reason) {}
    public record Decision(String status, String note) {}
    // đổi <= 6 về <= 5 sau demo để bỏ Thứ 7
    public static boolean weekday(LocalDate date) { return date.getDayOfWeek().getValue() <= 6; }
    public static void range(LocalDate from, LocalDate to) {
        if (from == null || to == null || to.isBefore(from) || from.plusYears(1).isBefore(to))
            throw new ResponseStatusException(BAD_REQUEST, "Khoảng ngày không hợp lệ (tối đa một năm)");
    }
    static String reason(String value) {
        if (value == null || value.isBlank() || value.trim().length() > 1000)
            throw new ResponseStatusException(BAD_REQUEST, "Nhập lý do từ 1 đến 1000 ký tự");
        return value.trim();
    }
    public Employee employee(Long id) {
        if (id == null) throw new ResponseStatusException(BAD_REQUEST, "Chọn nhân viên");
        return employees.findById(id).orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "Không tìm thấy nhân viên"));
    }
    @Transactional(readOnly=true)
    public List<Row> calendar(LocalDate from, LocalDate to) {
        range(from,to);
        return employees.findByActiveTrue().stream().filter(access::canRead).map(e -> new Row(e.getId(),
            e.getEmployeeCode(), e.getFullName(), e.getDepartment()==null?"Chưa phân phòng":e.getDepartment().getName(),
            e.getShift()==null?"Chưa phân ca":e.getShift().getName()+" · "+e.getShift().getCheckInTime()+"–"+e.getShift().getCheckOutTime(),
            days(e,from,to,LocalDateTime.now(ZONE)))).toList();
    }
    /** Shared by calendar and KPI, so corrections and approved leave cannot disagree. */
    public List<Day> days(Employee e, LocalDate from, LocalDate to, LocalDateTime now) {
        var evidence = logs.findWithFilters(e.getId(),from.atStartOfDay(),to.atTime(LocalTime.MAX));
        var corrections = adjustments.findByEmployeeIdAndWorkDateBetweenOrderByIdDesc(e.getId(),from,to);
        var requests = leaves.findByEmployeeIdOrderByIdDesc(e.getId());
        List<Day> result = new ArrayList<>();
        for (LocalDate date=from; !date.isAfter(to); date=date.plusDays(1)) {
            if (!weekday(date)) continue;
            final LocalDate d=date;
            var correction=corrections.stream().filter(a->a.workDate.equals(d)).findFirst().orElse(null);
            var leave=requests.stream().filter(l->l.status.equals("APPROVED") && !d.isBefore(l.startDate) && !d.isAfter(l.endDate)).findFirst().orElse(null);
            LocalTime in=evidence.stream().filter(l->l.getCheckType()==CheckType.IN && l.getCheckTime().toLocalDate().equals(d))
                .map(l->l.getCheckTime().toLocalTime()).min(LocalTime::compareTo).orElse(null);
            LocalTime out=evidence.stream().filter(l->l.getCheckType()==CheckType.OUT && l.getCheckTime().toLocalDate().equals(d))
                .map(l->l.getCheckTime().toLocalTime()).max(LocalTime::compareTo).orElse(null);
            if (correction != null && !correction.status.equals("RESET")) {
                result.add(resolve(e,d,correction.checkIn,correction.checkOut,correction.status,correction.reason,"MANUAL",now,schedules.at(e,d)));
            } else if (leave != null && in == null && out == null) {
                result.add(new Day(d,"EXCUSED_ABSENCE",null,null,false,false,false,leave.reason,"LEAVE"));
            } else {
                result.add(resolve(e,d,in,out,null,leave!=null?"Có đơn nghỉ đã duyệt nhưng vẫn phát sinh chấm công; cần kiểm tra":"","FACE",now,schedules.at(e,d)));
            }
        }
        return result;
    }
    static Day resolve(Employee e, LocalDate date, LocalTime in, LocalTime out, String override, String reason, String source, LocalDateTime now) {
        return resolve(e,date,in,out,override,reason,source,now,e.getShift());
    }
    static Day resolve(Employee e, LocalDate date, LocalTime in, LocalTime out, String override, String reason, String source, LocalDateTime now, Shift shift) {
        if (override != null && !override.equals("PRESENT"))
            return new Day(date,override,null,null,false,false,false,reason,source);
        boolean late=in!=null && shift!=null && in.isAfter(shift.getCheckInTime().plusMinutes(shift.getLateToleranceMinutes()==null?0:shift.getLateToleranceMinutes()));
        boolean early=out!=null && shift!=null && out.isBefore(shift.getCheckOutTime());
        boolean overtime=out!=null && shift!=null && out.isAfter(shift.getCheckOutTime());
        String status;
        if (e.getCreatedAt()!=null && date.isBefore(e.getCreatedAt().toLocalDate())) status="NOT_EMPLOYED";
        else if (date.isAfter(now.toLocalDate())) status="UPCOMING";
        else if (shift==null) status="NO_SHIFT";
        else if (in!=null || out!=null) {
            status=in==null || (out==null && (date.isBefore(now.toLocalDate()) || shift!=null && now.toLocalTime().isAfter(shift.getCheckOutTime())))
                ?"INCOMPLETE":late?"LATE":"PRESENT";
        }
        else if (date.equals(now.toLocalDate()) && !now.toLocalTime().isAfter(shift.getCheckOutTime())) status="PENDING";
        else status="ABSENT";
        return new Day(date,status,in,out,late,early,overtime,reason,source);
    }
    @Transactional
    public AttendanceAdjustment correct(Correction req) {
        access.admin();
        var e=employee(req.employeeId());
        if (req.date()==null || !weekday(req.date()) || req.date().isAfter(LocalDate.now(ZONE)))
            throw new ResponseStatusException(BAD_REQUEST,"Chỉ điều chỉnh ngày thứ Hai–thứ Sáu đã đến");
        if (e.getCreatedAt()!=null && req.date().isBefore(e.getCreatedAt().toLocalDate()))
            throw new ResponseStatusException(BAD_REQUEST,"Ngày trước khi có hồ sơ nhân viên");
        if (req.status()==null || !Set.of("PRESENT","ABSENT","EXCUSED_ABSENCE","RESET").contains(req.status()))
            throw new ResponseStatusException(BAD_REQUEST,"Trạng thái điều chỉnh không hợp lệ");
        if (req.status().equals("PRESENT") && (req.checkIn()==null || req.checkOut()==null || !req.checkOut().isAfter(req.checkIn())))
            throw new ResponseStatusException(BAD_REQUEST,"Có mặt cần giờ vào, giờ ra hợp lệ trong cùng ngày");
        if (req.date().equals(LocalDate.now(ZONE)) && req.status().equals("PRESENT") && req.checkOut().isAfter(LocalTime.now(ZONE)))
            throw new ResponseStatusException(BAD_REQUEST,"Không ghi giờ ra trong tương lai");
        var a=new AttendanceAdjustment();
        a.employee=e; a.workDate=req.date(); a.status=req.status(); a.reason=reason(req.reason());
        a.checkIn=req.status().equals("PRESENT")?req.checkIn():null;
        a.checkOut=req.status().equals("PRESENT")?req.checkOut():null;
        a.actor=access.user().getUsername(); a.recordedAt=LocalDateTime.now(ZONE);
        return adjustments.save(a);
    }
    public List<AttendanceAdjustment> history(Long id, LocalDate date) {
        access.admin(); return adjustments.findByEmployeeIdAndWorkDateBetweenOrderByIdDesc(id,date,date);
    }
    @Transactional
    public LeaveRequest submit(LeaveInput req) {
        var self=access.self();
        // Lock the employee to serialize overlapping submissions for the same person.
        employees.lockById(self.getId());
        range(req.startDate(),req.endDate());
        if (!weekday(req.startDate()) || !weekday(req.endDate())) throw new ResponseStatusException(BAD_REQUEST,"Ngày bắt đầu/kết thúc phải là ngày thứ Hai–thứ Sáu");
        if (self.getCreatedAt()!=null && req.startDate().isBefore(self.getCreatedAt().toLocalDate()))
            throw new ResponseStatusException(BAD_REQUEST,"Ngày nghỉ trước ngày tạo hồ sơ");
        boolean overlap=leaves.findByEmployeeIdOrderByIdDesc(self.getId()).stream().anyMatch(l->
            Set.of("PENDING","APPROVED").contains(l.status) && !l.endDate.isBefore(req.startDate()) && !l.startDate.isAfter(req.endDate()));
        if (overlap) throw new ResponseStatusException(CONFLICT,"Đã có đơn chờ duyệt hoặc được duyệt trong khoảng ngày này");
        var l=new LeaveRequest(); l.employee=self; l.startDate=req.startDate(); l.endDate=req.endDate(); l.reason=reason(req.reason());
        return leaves.save(l);
    }
    public List<LeaveRequest> requests() { return leaves.findAll().stream().filter(l->access.canRead(l.employee)).sorted(Comparator.comparing((LeaveRequest l)->l.id).reversed()).toList(); }
    @Transactional
    public LeaveRequest decide(Long id, Decision req) {
        access.admin();
        var l=leaves.findById(id).orElseThrow(()->new ResponseStatusException(NOT_FOUND));
        if (!l.status.equals("PENDING")) throw new ResponseStatusException(CONFLICT,"Đơn đã được xử lý");
        if (!Set.of("APPROVED","REJECTED").contains(req.status()==null?"":req.status())) throw new ResponseStatusException(BAD_REQUEST);
        if (access.user().getEmployee()!=null && access.user().getEmployee().getId().equals(l.employee.getId()))
            throw new ResponseStatusException(FORBIDDEN,"Không tự duyệt đơn của mình");
        l.status=req.status(); l.reviewNote=reason(req.note()); l.reviewedBy=access.user().getUsername(); l.reviewedAt=LocalDateTime.now(ZONE);
        return leaves.save(l);
    }
    @Transactional
    public LeaveRequest cancel(Long id) {
        var l=leaves.findById(id).orElseThrow(()->new ResponseStatusException(NOT_FOUND));
        if (!access.self().getId().equals(l.employee.getId())) throw new ResponseStatusException(FORBIDDEN);
        if (!l.status.equals("PENDING")) throw new ResponseStatusException(CONFLICT,"Chỉ rút đơn đang chờ duyệt");
        l.status="CANCELLED"; return leaves.save(l);
    }
}
