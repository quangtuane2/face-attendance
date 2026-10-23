package com.example.attendance.service;
import com.example.attendance.entity.*;
import com.example.attendance.repository.EmployeeScheduleRepository;
import org.springframework.stereotype.Service;
import java.time.*;

@Service
public class ScheduleService {
    private final EmployeeScheduleRepository history;
    private final AccessScope access;
    public ScheduleService(EmployeeScheduleRepository history,AccessScope access) {this.history=history;this.access=access;}
    public static LocalDate nextWorkday() {
        var d=LocalDate.now(WorkdayService.ZONE).plusDays(1);
        while(!WorkdayService.weekday(d)) d=d.plusDays(1);
        return d;
    }
    public void change(Employee employee,Shift next) {
        if(history.findByEmployeeIdOrderByEffectiveFromDescIdDesc(employee.getId()).isEmpty())
            save(employee,employee.getShift(),employee.getCreatedAt()==null?LocalDate.of(1970,1,1):employee.getCreatedAt().toLocalDate());
        save(employee,next,nextWorkday());
    }
    private void save(Employee employee,Shift shift,LocalDate effective) {
        var s=new EmployeeSchedule();s.employeeId=employee.getId();s.effectiveFrom=effective;
        if(shift!=null){s.shiftName=shift.getName();s.checkInTime=shift.getCheckInTime();s.checkOutTime=shift.getCheckOutTime();s.tolerance=shift.getLateToleranceMinutes();}
        s.actor=access.user().getUsername();s.recordedAt=LocalDateTime.now(WorkdayService.ZONE);history.save(s);
    }
    public Shift at(Employee employee,LocalDate date) {
        var entries=history.findByEmployeeIdOrderByEffectiveFromDescIdDesc(employee.getId());
        if(entries.isEmpty()) return employee.getShift();
        var snapshot=entries.stream().filter(h->!h.effectiveFrom.isAfter(date)).findFirst().orElse(null);
        if(snapshot==null || snapshot.checkInTime==null) return null;
        var shift=new Shift();shift.setName(snapshot.shiftName);shift.setCheckInTime(snapshot.checkInTime);shift.setCheckOutTime(snapshot.checkOutTime);shift.setLateToleranceMinutes(snapshot.tolerance);return shift;
    }
}
