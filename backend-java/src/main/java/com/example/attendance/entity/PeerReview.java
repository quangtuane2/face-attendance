package com.example.attendance.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "peer_reviews", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"period_id","reviewer_id","reviewee_id"})
})
@JsonIgnoreProperties({"hibernateLazyInitializer","handler"})
public class PeerReview {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "period_id", nullable = false)
    @JsonIgnoreProperties({"scores","hibernateLazyInitializer"})
    private KpiPeriod period;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewer_id", nullable = false)
    @JsonIgnoreProperties({"attendanceLogs","department","shift"})
    private Employee reviewer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewee_id", nullable = false)
    @JsonIgnoreProperties({"attendanceLogs","department","shift"})
    private Employee reviewee;

    @Column(nullable = false)
    private Integer score;   // 1–5 sao

    @Column(columnDefinition = "TEXT")
    private String comment;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() { this.createdAt = LocalDateTime.now(); }

    // Getters & Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public KpiPeriod getPeriod() { return period; }
    public void setPeriod(KpiPeriod period) { this.period = period; }
    public Employee getReviewer() { return reviewer; }
    public void setReviewer(Employee reviewer) { this.reviewer = reviewer; }
    public Employee getReviewee() { return reviewee; }
    public void setReviewee(Employee reviewee) { this.reviewee = reviewee; }
    public Integer getScore() { return score; }
    public void setScore(Integer score) { this.score = score; }
    public String getComment() { return comment; }
    public void setComment(String comment) { this.comment = comment; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}
