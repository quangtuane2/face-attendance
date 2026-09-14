package com.example.attendance.repository;

import com.example.attendance.entity.KpiScore;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface KpiScoreRepository extends JpaRepository<KpiScore, Long> {

    List<KpiScore> findByPeriodIdOrderByTotalScoreDesc(Long periodId);

    Optional<KpiScore> findByPeriodIdAndEmployeeId(Long periodId, Long employeeId);

    List<KpiScore> findByEmployeeIdOrderByPeriodStartDateDesc(Long employeeId);

    // Đếm nhân viên theo xếp loại trong một kỳ
    @Query("SELECT k.rank, COUNT(k) FROM KpiScore k WHERE k.period.id = :periodId GROUP BY k.rank")
    List<Object[]> countByRankInPeriod(@Param("periodId") Long periodId);

    boolean existsByPeriodIdAndEmployeeId(Long periodId, Long employeeId);
}
