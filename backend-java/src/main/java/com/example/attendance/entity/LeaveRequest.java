package com.example.attendance.entity;

import jakarta.persistence.*;
import java.time.*;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@Entity @Table(name="leave_requests")
public class LeaveRequest {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) public Long id;
    @Version public Long version;
    @ManyToOne(optional=false) @JoinColumn(name="employee_id", foreignKey=@ForeignKey(ConstraintMode.NO_CONSTRAINT))
    @JsonIgnoreProperties({"attendanceLogs", "department", "shift"}) public Employee employee;
    @Column(nullable=false) public LocalDate startDate;
    @Column(nullable=false) public LocalDate endDate;
    @Column(nullable=false,length=1000) public String reason;
    @Column(nullable=false) public String status = "PENDING";
    public String reviewedBy;
    @Column(length=1000) public String reviewNote;
    public LocalDateTime reviewedAt;
    @Column(nullable=false) public LocalDateTime createdAt = LocalDateTime.now();
}
