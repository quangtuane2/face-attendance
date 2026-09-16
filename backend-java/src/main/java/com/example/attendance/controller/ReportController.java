package com.example.attendance.controller;

import com.example.attendance.service.ReportService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    @Autowired
    private ReportService reportService;

    @GetMapping("/attendance/excel")
    public ResponseEntity<byte[]> exportAttendance() {
        try {
            byte[] data = reportService.exportAttendanceToExcel();
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"Bang_Cham_Cong.xlsx\"")
                    .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(data);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.internalServerError().build();
        }
    }

    @GetMapping("/tasks/excel")
    public ResponseEntity<byte[]> exportTasks(@RequestParam(required = false) Long departmentId) {
        try {
            byte[] data = reportService.exportTasksByDepartmentToExcel(departmentId);
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"Danh_Sach_Cong_Viec.xlsx\"")
                    .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .body(data);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.internalServerError().build();
        }
    }

    @GetMapping("/kpi/{periodId}/pdf")
    public ResponseEntity<byte[]> exportKpiPdf(@PathVariable Long periodId) {
        try {
            byte[] data = reportService.exportKpiToPdf(periodId);
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"Bao_Cao_KPI.pdf\"")
                    .contentType(MediaType.APPLICATION_PDF)
                    .body(data);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.internalServerError().build();
        }
    }

    @GetMapping("/meetings/{id}/pdf")
    public ResponseEntity<byte[]> exportMeetingPdf(@PathVariable Long id) {
        try {
            byte[] data = reportService.exportMeetingMinutesToPdf(id);
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"Bien_Ban_Hop.pdf\"")
                    .contentType(MediaType.APPLICATION_PDF)
                    .body(data);
        } catch (Exception e) {
            e.printStackTrace();
            return ResponseEntity.internalServerError().build();
        }
    }
}
