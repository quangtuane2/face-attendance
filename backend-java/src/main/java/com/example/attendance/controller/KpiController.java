package com.example.attendance.controller;

import com.example.attendance.entity.*;
import com.example.attendance.repository.*;
import com.example.attendance.service.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
import java.math.BigDecimal;
import java.util.*;
import static org.springframework.http.HttpStatus.*;

@RestController @RequestMapping("/api/kpi")
public class KpiController {
    private final KpiPeriodRepository periods;
    private final KpiScoreRepository scores;
    private final EmployeeRepository employees;
    private final TaskRepository tasks;
    private final WorkdayService workdays;
    private final AccessScope access;
    public KpiController(KpiPeriodRepository periods,KpiScoreRepository scores,EmployeeRepository employees,
            TaskRepository tasks,WorkdayService workdays,AccessScope access) {
        this.periods=periods;this.scores=scores;this.employees=employees;this.tasks=tasks;this.workdays=workdays;this.access=access;
    }
    record PeriodInput(String name,LocalDate startDate,LocalDate endDate,KpiPeriod.PeriodType periodType) {}
    @GetMapping("/periods") public Object periods() { return periods.findAllByOrderByStartDateDesc(); }
    @PostMapping("/periods") public Object create(@RequestBody PeriodInput r) {
        access.admin(); WorkdayService.range(r.startDate(),r.endDate());
        if (r.name()==null || r.name().isBlank() || r.name().length()>100) throw new ResponseStatusException(BAD_REQUEST,"Nhập tên kỳ tối đa 100 ký tự");
        var p=new KpiPeriod();p.setName(r.name().trim());p.setStartDate(r.startDate());p.setEndDate(r.endDate());
        if(r.periodType()!=null) p.setPeriodType(r.periodType()); return periods.save(p);
    }
    private KpiPeriod period(Long id) { return periods.findById(id).orElseThrow(()->new ResponseStatusException(NOT_FOUND)); }
    @PatchMapping("/periods/{id}/status") public Object status(@PathVariable Long id,@RequestBody Map<String,String> r) {
        access.admin();var p=period(id);
        try { p.setStatus(KpiPeriod.PeriodStatus.valueOf(r.get("status"))); }
        catch(Exception e) { throw new ResponseStatusException(BAD_REQUEST,"Trạng thái không hợp lệ"); }
        return periods.save(p);
    }
    @DeleteMapping("/periods/{id}") public Object delete(@PathVariable Long id) {
        access.admin();var p=period(id);
        if(!scores.findByPeriodIdOrderByTotalScoreDesc(id).isEmpty()) throw new ResponseStatusException(CONFLICT,"Kỳ đã có kết quả; đóng kỳ để lưu lịch sử");
        periods.delete(p);return Map.of("message","Đã xóa kỳ trống");
    }
    @GetMapping("/periods/{id}/scores") public Object scores(@PathVariable Long id) {
        return scores.findByPeriodIdOrderByTotalScoreDesc(id).stream().filter(s->access.canRead(s.getEmployee())).toList();
    }
    @GetMapping("/periods/{id}/scores/{employeeId}") public Object score(@PathVariable Long id,@PathVariable Long employeeId) {
        access.read(workdays.employee(employeeId));return scores.findByPeriodIdAndEmployeeId(id,employeeId).orElseThrow(()->new ResponseStatusException(NOT_FOUND));
    }
    @GetMapping("/employees/{employeeId}/history") public Object history(@PathVariable Long employeeId) {
        access.read(workdays.employee(employeeId));return scores.findByEmployeeIdOrderByPeriodStartDateDesc(employeeId);
    }
    @PostMapping("/periods/{id}/calculate") @Transactional public Object calculate(@PathVariable Long id) {
        access.admin();var p=period(id);
        if(p.getStatus()==KpiPeriod.PeriodStatus.CLOSED) throw new ResponseStatusException(CONFLICT,"Mở lại kỳ trước khi tính lại");
        LocalDate cutoff=LocalDate.now(WorkdayService.ZONE).minusDays(1);
        if(p.getEndDate().isBefore(cutoff)) cutoff=p.getEndDate();
        if(cutoff.isBefore(p.getStartDate())) throw new ResponseStatusException(BAD_REQUEST,"Chưa có ngày đã kết thúc trong kỳ");
        int count=0;
        for(var e:employees.findByActiveTrue()) {
            var s=scores.findByPeriodIdAndEmployeeId(id,e.getId()).orElse(new KpiScore());s.setEmployee(e);s.setPeriod(p);
            var days=workdays.days(e,p.getStartDate(),cutoff,LocalDateTime.now(WorkdayService.ZONE)).stream()
                .filter(d->!Set.of("EXCUSED_ABSENCE","NO_SHIFT","NOT_EMPLOYED","UPCOMING","PENDING").contains(d.status())).toList();
            double points=days.stream().mapToDouble(d->d.checkIn()==null?0:
                (d.checkOut()!=null ? 60 : 30) + (!d.late() && !d.earlyLeave() && d.checkOut()!=null ? 40 : 0)).sum();
            s.setAttendanceScore(days.isEmpty()?null:rounded(points/days.size()));
            LocalDate end=cutoff;
            var due=tasks.findByAssigneeId(e.getId()).stream().filter(t->t.getStatus()!=Task.TaskStatus.CANCELLED && t.getDueDate()!=null
                && !t.getDueDate().isBefore(p.getStartDate()) && !t.getDueDate().isAfter(end)).toList();
            long done=due.stream().filter(t->t.getStatus()==Task.TaskStatus.DONE && t.getCompletedAt()!=null
                && !t.getCompletedAt().toLocalDate().isAfter(t.getDueDate())).count();
            s.setTaskScore(due.isEmpty()?null:rounded(100.0*done/due.size()));
            s.computeTotal();scores.save(s);count++;
        }
        p.setStatus(KpiPeriod.PeriodStatus.EVALUATING);periods.save(p);
        return Map.of("count",count,"through",cutoff,"message","Đã tính chỉ số nội bộ đến ngày "+cutoff);
    }
    private BigDecimal rounded(double value) { return BigDecimal.valueOf(Math.round(value*100)/100.0); }
}
