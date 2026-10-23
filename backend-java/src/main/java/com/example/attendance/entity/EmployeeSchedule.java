package com.example.attendance.entity;
import jakarta.persistence.*;
import java.time.*;

/** Effective-dated snapshot: changing a shift must not rewrite past punctuality. */
@Entity @Table(name="employee_schedules")
public class EmployeeSchedule {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    @Column(nullable=false) public Long employeeId;
    @Column(nullable=false) public LocalDate effectiveFrom;
    public String shiftName;
    public LocalTime checkInTime;
    public LocalTime checkOutTime;
    public Integer tolerance;
    public String actor;
    public LocalDateTime recordedAt;
}
