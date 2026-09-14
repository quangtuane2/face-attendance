package com.example.attendance.repository;

import com.example.attendance.entity.PeerReview;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PeerReviewRepository extends JpaRepository<PeerReview, Long> {

    List<PeerReview> findByPeriodIdAndRevieweeId(Long periodId, Long revieweeId);

    List<PeerReview> findByPeriodIdAndReviewerId(Long periodId, Long reviewerId);

    Optional<PeerReview> findByPeriodIdAndReviewerIdAndRevieweeId(Long periodId, Long reviewerId, Long revieweeId);

    boolean existsByPeriodIdAndReviewerIdAndRevieweeId(Long periodId, Long reviewerId, Long revieweeId);

    // Điểm trung bình của một nhân viên trong một kỳ
    @Query("SELECT AVG(pr.score) FROM PeerReview pr WHERE pr.period.id = :periodId AND pr.reviewee.id = :employeeId")
    Double avgScoreByPeriodAndEmployee(@Param("periodId") Long periodId, @Param("employeeId") Long employeeId);
}
