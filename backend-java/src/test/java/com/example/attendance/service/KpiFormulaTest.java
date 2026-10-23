package com.example.attendance.service;
import com.example.attendance.entity.KpiScore;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import static org.junit.jupiter.api.Assertions.*;
class KpiFormulaTest {
    @Test void formulaCalculatesWeightedScore() {
        var s=new KpiScore();s.setAttendanceScore(new BigDecimal("80"));s.setTaskScore(new BigDecimal("50"));
        s.computeTotal();
        assertEquals(59.0,s.getTotalScore().doubleValue());assertEquals(2,s.getFormulaVersion());
    }
    @Test void noTasksDoesNotGrantAutomaticHundredPoints() {
        var s=new KpiScore();s.setAttendanceScore(new BigDecimal("80"));s.setTaskScore(null);s.computeTotal();
        assertEquals(80.0,s.getTotalScore().doubleValue());
        s.setAttendanceScore(null);s.computeTotal();assertNull(s.getTotalScore());assertNull(s.getRank());
    }
}
