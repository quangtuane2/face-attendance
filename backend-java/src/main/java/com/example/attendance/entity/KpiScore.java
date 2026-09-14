package com.example.attendance.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "kpi_scores", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"period_id", "employee_id"})
})
@JsonIgnoreProperties({"hibernateLazyInitializer","handler"})
public class KpiScore {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "period_id", nullable = false)
    @JsonIgnoreProperties({"scores","hibernateLazyInitializer"})
    private KpiPeriod period;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "employee_id", nullable = false)
    @JsonIgnoreProperties({"attendanceLogs","department","shift"})
    private Employee employee;

    // 4 thành phần điểm (0–100)
    @Column(name = "attendance_score",   precision = 5, scale = 2)
    private BigDecimal attendanceScore   = BigDecimal.ZERO;

    @Column(name = "task_score",         precision = 5, scale = 2)
    private BigDecimal taskScore         = BigDecimal.ZERO;

    @Column(name = "peer_review_score",  precision = 5, scale = 2)
    private BigDecimal peerReviewScore   = BigDecimal.ZERO;

    @Column(name = "manager_score",      precision = 5, scale = 2)
    private BigDecimal managerScore      = BigDecimal.ZERO;

    // Điểm tổng hợp có trọng số
    @Column(name = "total_score",        precision = 5, scale = 2)
    private BigDecimal totalScore        = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "`rank`")
    private KpiRank rank;

    @Column(name = "calculated_at")
    private LocalDateTime calculatedAt;

    public enum KpiRank { EXCELLENT, GOOD, AVERAGE, POOR }

    // ─── Helpers ──────────────────────────────────────────
    /** Tính tổng điểm có trọng số và xếp loại */
    public void computeTotal() {
        // Trọng số: Chuyên cần 30%, Task 40%, Đồng nghiệp 15%, Cấp trên 15%
        double total =
            attendanceScore.doubleValue()  * 0.30 +
            taskScore.doubleValue()        * 0.40 +
            peerReviewScore.doubleValue()  * 0.15 +
            managerScore.doubleValue()     * 0.15;

        this.totalScore    = BigDecimal.valueOf(Math.round(total * 100.0) / 100.0);
        this.calculatedAt  = LocalDateTime.now();

        if      (total >= 90) this.rank = KpiRank.EXCELLENT;
        else if (total >= 70) this.rank = KpiRank.GOOD;
        else if (total >= 50) this.rank = KpiRank.AVERAGE;
        else                  this.rank = KpiRank.POOR;
    }

    // Getters & Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public KpiPeriod getPeriod() { return period; }
    public void setPeriod(KpiPeriod period) { this.period = period; }
    public Employee getEmployee() { return employee; }
    public void setEmployee(Employee employee) { this.employee = employee; }
    public BigDecimal getAttendanceScore() { return attendanceScore; }
    public void setAttendanceScore(BigDecimal v) { this.attendanceScore = v; }
    public BigDecimal getTaskScore() { return taskScore; }
    public void setTaskScore(BigDecimal v) { this.taskScore = v; }
    public BigDecimal getPeerReviewScore() { return peerReviewScore; }
    public void setPeerReviewScore(BigDecimal v) { this.peerReviewScore = v; }
    public BigDecimal getManagerScore() { return managerScore; }
    public void setManagerScore(BigDecimal v) { this.managerScore = v; }
    public BigDecimal getTotalScore() { return totalScore; }
    public void setTotalScore(BigDecimal v) { this.totalScore = v; }
    public KpiRank getRank() { return rank; }
    public void setRank(KpiRank rank) { this.rank = rank; }
    public LocalDateTime getCalculatedAt() { return calculatedAt; }
}
