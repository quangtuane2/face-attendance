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

    // 2 thành phần điểm (0–100)
    @Column(name = "attendance_score",   precision = 5, scale = 2)
    private BigDecimal attendanceScore   = BigDecimal.ZERO;

    @Column(name = "task_score",         precision = 5, scale = 2)
    private BigDecimal taskScore         = BigDecimal.ZERO;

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
        // Operational index only. A missing component is N/A, never an automatic 100.
        double weight = (attendanceScore == null ? 0 : .3) + (taskScore == null ? 0 : .7);
        double total = weight == 0 ? 0 : ((attendanceScore == null ? 0 : attendanceScore.doubleValue() * .3)
            + (taskScore == null ? 0 : taskScore.doubleValue() * .7)) / weight;
        this.totalScore = weight == 0 ? null : BigDecimal.valueOf(Math.round(total * 100.0) / 100.0);
        this.formulaVersion = 2;
        this.calculatedAt  = LocalDateTime.now();

        if (weight == 0) this.rank = null;
        else if (total >= 90) this.rank = KpiRank.EXCELLENT;
        else if (total >= 70) this.rank = KpiRank.GOOD;
        else if (total >= 50) this.rank = KpiRank.AVERAGE;
        else                  this.rank = KpiRank.POOR;
    }

    private Integer formulaVersion;
    public Integer getFormulaVersion() { return formulaVersion; }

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
    public BigDecimal getTotalScore() { return totalScore; }
    public void setTotalScore(BigDecimal v) { this.totalScore = v; }
    public KpiRank getRank() { return rank; }
    public void setRank(KpiRank rank) { this.rank = rank; }
    public LocalDateTime getCalculatedAt() { return calculatedAt; }
}
