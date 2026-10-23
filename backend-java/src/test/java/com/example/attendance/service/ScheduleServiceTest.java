package com.example.attendance.service;
import com.example.attendance.entity.*;
import com.example.attendance.repository.EmployeeScheduleRepository;
import org.junit.jupiter.api.Test;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class ScheduleServiceTest {
    @Test void historicalScheduleSurvivesNewAssignmentAndUnassignedBaseline() {
        var repository=mock(EmployeeScheduleRepository.class);
        var access=mock(AccessScope.class);
        var service=new ScheduleService(repository,access);
        var employee=new Employee();employee.setId(1L);
        var next=new EmployeeSchedule();next.effectiveFrom=LocalDate.of(2026,10,26);next.shiftName="Cả ngày";next.checkInTime=LocalTime.of(7,30);next.checkOutTime=LocalTime.of(17,30);next.tolerance=0;
        var old=new EmployeeSchedule();old.effectiveFrom=LocalDate.of(2026,1,1);old.shiftName="Ca sáng";old.checkInTime=LocalTime.of(7,30);old.checkOutTime=LocalTime.of(11,30);old.tolerance=15;
        when(repository.findByEmployeeIdOrderByEffectiveFromDescIdDesc(1L)).thenReturn(List.of(next,old));
        assertEquals(LocalTime.of(11,30),service.at(employee,LocalDate.of(2026,10,23)).getCheckOutTime());
        assertEquals(LocalTime.of(17,30),service.at(employee,LocalDate.of(2026,10,26)).getCheckOutTime());
        old.checkInTime=null;assertNull(service.at(employee,LocalDate.of(2026,10,23)));
    }
}
