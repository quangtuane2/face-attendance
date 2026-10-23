package com.example.attendance.entity;

import jakarta.persistence.*;
import java.time.*;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Append-only corrections; original biometric evidence is never overwritten. */
@Entity
@Table(name="attendance_adjustments", indexes=@Index(columnList="employee_id,workDate"))
public class AttendanceAdjustment {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    @ManyToOne(optional=false) @JoinColumn(name="employee_id", foreignKey=@ForeignKey(ConstraintMode.NO_CONSTRAINT))
    @JsonIgnoreProperties({"attendanceLogs", "department", "shift"}) public Employee employee;
    @Column(nullable=false) public LocalDate workDate;
    @Column(nullable=false) public String status;
    public LocalTime checkIn;
    public LocalTime checkOut;
    @Column(nullable=false,length=1000) public String reason;
    @Column(nullable=false) public String actor;
    @Column(nullable=false) public LocalDateTime recordedAt;
}
