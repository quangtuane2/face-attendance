package com.example.attendance.service;

import com.example.attendance.entity.*;
import com.example.attendance.repository.*;
import org.junit.jupiter.api.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class WorkdayServiceTest {
    EmployeeRepository employees=mock(EmployeeRepository.class);
    AttendanceLogRepository logs=mock(AttendanceLogRepository.class);
    AttendanceAdjustmentRepository adjustments=mock(AttendanceAdjustmentRepository.class);
    LeaveRequestRepository leaves=mock(LeaveRequestRepository.class);
    AccessScope access=mock(AccessScope.class);
    ScheduleService schedules=mock(ScheduleService.class);
    WorkdayService service=new WorkdayService(employees,logs,adjustments,leaves,access,schedules);
    Employee employee;
    LocalDate monday=LocalDate.of(2026,10,19);
    @BeforeEach void setup() {
        employee=new Employee();employee.setId(1L);
        var shift=new Shift();shift.setCheckInTime(LocalTime.of(7,30));shift.setCheckOutTime(LocalTime.of(17,30));shift.setLateToleranceMinutes(0);
        employee.setShift(shift);
        when(schedules.at(any(),any())).thenReturn(shift);
        when(employees.findById(1L)).thenReturn(Optional.of(employee));
        when(access.self()).thenReturn(employee);
        var u=new User();u.setUsername("admin");when(access.user()).thenReturn(u);
    }
    @Test void weekendsAreExcluded() {
        var days=service.days(employee,monday,monday.plusDays(6),monday.plusDays(7).atStartOfDay());
        assertEquals(5,days.size());
    }
    @Test void todayWithoutScanIsPendingUntilShiftEnds() {
        var day=WorkdayService.resolve(employee,monday,null,null,null,"","FACE",monday.atTime(16,0));
        assertEquals("PENDING",day.status());
        assertEquals("ABSENT",WorkdayService.resolve(employee,monday,null,null,null,"","FACE",monday.atTime(18,0)).status());
    }
    @Test void futureDayIsNotAbsent() {
        assertEquals("UPCOMING",WorkdayService.resolve(employee,monday.plusDays(1),null,null,null,"","FACE",monday.atTime(18,0)).status());
    }
    @Test void arrivalAndDepartureFlagsAreIndependent() {
        var day=WorkdayService.resolve(employee,monday,LocalTime.of(8,0),LocalTime.of(18,0),null,"","FACE",monday.atTime(19,0));
        assertTrue(day.late());assertTrue(day.lateDeparture());assertFalse(day.earlyLeave());
    }
    @Test void missingCheckoutIsIncompleteAfterShift() {
        assertEquals("INCOMPLETE",WorkdayService.resolve(employee,monday,LocalTime.of(7,30),null,null,"","FACE",monday.atTime(18,0)).status());
    }
    @Test void approvedLeaveAndLatestManualCorrectionHaveExplicitPrecedence() {
        var l=new LeaveRequest();l.status="APPROVED";l.startDate=monday;l.endDate=monday;l.reason="Nghỉ ốm";
        when(leaves.findByEmployeeIdOrderByIdDesc(1L)).thenReturn(List.of(l));
        assertEquals("EXCUSED_ABSENCE",service.days(employee,monday,monday,monday.atTime(18,0)).get(0).status());
        var a=new AttendanceAdjustment();a.workDate=monday;a.status="ABSENT";a.reason="Sai ngày trong đơn";
        when(adjustments.findByEmployeeIdAndWorkDateBetweenOrderByIdDesc(1L,monday,monday)).thenReturn(List.of(a));
        assertEquals("ABSENT",service.days(employee,monday,monday,monday.atTime(18,0)).get(0).status());
        a.status="RESET";
        assertEquals("EXCUSED_ABSENCE",service.days(employee,monday,monday,monday.atTime(18,0)).get(0).status());
    }
    @Test void duplicateLeaveIsRejected() {
        var l=new LeaveRequest();l.startDate=monday;l.endDate=monday.plusDays(2);
        when(leaves.findByEmployeeIdOrderByIdDesc(1L)).thenReturn(List.of(l));
        assertEquals(409,assertThrows(ResponseStatusException.class,()->service.submit(new WorkdayService.LeaveInput(monday.plusDays(1),monday.plusDays(3),"Ốm"))).getStatusCode().value());
        verify(leaves,never()).save(any());
    }
    @Test void employeeCannotDecideAnotherPersonsLeave() {
        doThrow(new ResponseStatusException(org.springframework.http.HttpStatus.FORBIDDEN)).when(access).admin();
        assertThrows(ResponseStatusException.class,()->service.decide(1L,new WorkdayService.Decision("APPROVED","OK")));
        verifyNoInteractions(leaves);
    }
    @Test void reviewedLeaveCannotBeReviewedTwice() {
        var l=new LeaveRequest();l.status="APPROVED";
        when(leaves.findById(1L)).thenReturn(Optional.of(l));
        assertEquals(409,assertThrows(ResponseStatusException.class,()->service.decide(1L,new WorkdayService.Decision("REJECTED","Đổi ý"))).getStatusCode().value());
    }
    @Test void futureCorrectionIsRejected() {
        var future=LocalDate.now(WorkdayService.ZONE).plusWeeks(1);
        assertThrows(ResponseStatusException.class,()->service.correct(new WorkdayService.Correction(1L,future,"ABSENT",null,null,"Lý do")));
        verify(adjustments,never()).save(any());
    }
    @Test void presentCorrectionNeedsCoherentTimes() {
        var past=LocalDate.now(WorkdayService.ZONE).minusWeeks(1);
        while(!WorkdayService.weekday(past)) past=past.minusDays(1);
        final var date=past;
        assertThrows(ResponseStatusException.class,()->service.correct(new WorkdayService.Correction(1L,date,"PRESENT",LocalTime.NOON,LocalTime.of(8,0),"Quên chấm")));
        verify(adjustments,never()).save(any());
    }
    @Test void correctionRecordsActorAndRetainsOriginalEvidence() {
        var past=LocalDate.now(WorkdayService.ZONE).minusWeeks(1);
        while(!WorkdayService.weekday(past)) past=past.minusDays(1);
        when(adjustments.save(any())).thenAnswer(a->a.getArgument(0));
        var correction=service.correct(new WorkdayService.Correction(1L,past,"EXCUSED_ABSENCE",null,null,"Nghỉ ốm"));
        assertEquals("admin",correction.actor);assertNotNull(correction.recordedAt);assertEquals("Nghỉ ốm",correction.reason);
        verifyNoInteractions(logs);
    }
}
