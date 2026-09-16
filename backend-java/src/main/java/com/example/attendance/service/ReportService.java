package com.example.attendance.service;

import com.example.attendance.entity.*;
import com.example.attendance.repository.*;
import com.itextpdf.text.*;
import com.itextpdf.text.pdf.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class ReportService {

    @Autowired
    private AttendanceLogRepository attendanceRepo;
    @Autowired
    private EmployeeRepository employeeRepo;
    @Autowired
    private TaskRepository taskRepo;
    @Autowired
    private MeetingRepository meetingRepo;
    @Autowired
    private KpiScoreRepository kpiScoreRepo;
    @Autowired
    private KpiPeriodRepository kpiPeriodRepo;

    // --- XUẤT EXCEL: BẢNG CHẤM CÔNG ---
    public byte[] exportAttendanceToExcel() throws Exception {
        List<Employee> employees = employeeRepo.findAll();

        try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("Bảng Chấm Công");

            // Header style
            CellStyle headerStyle = workbook.createCellStyle();
            org.apache.poi.ss.usermodel.Font headerFont = workbook.createFont();
            headerFont.setBold(true);
            headerStyle.setFont(headerFont);
            headerStyle.setAlignment(HorizontalAlignment.CENTER);

            // Create header row
            Row headerRow = sheet.createRow(0);
            String[] columns = { "Mã NV", "Họ và Tên", "Phòng ban", "Chức vụ", "Chuyên cần (%)" };
            for (int i = 0; i < columns.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(columns[i]);
                cell.setCellStyle(headerStyle);
            }

            // Fill data
            int rowIdx = 1;
            for (Employee emp : employees) {
                Row row = sheet.createRow(rowIdx++);
                row.createCell(0).setCellValue(emp.getEmployeeCode());
                row.createCell(1).setCellValue(emp.getFullName());
                row.createCell(2).setCellValue(emp.getDepartment() != null ? emp.getDepartment().getName() : "");
                row.createCell(3).setCellValue(emp.getEmail() != null ? emp.getEmail() : "");

                // Demo tính tỷ lệ chuyên cần (sẽ phải tính dựa trên log thực tế nếu có thời
                // gian)
                long totalLogs = attendanceRepo.findAll().stream()
                        .filter(l -> l.getEmployee().getId().equals(emp.getId())).count();
                long onTimeLogs = attendanceRepo.findAll().stream()
                        .filter(l -> l.getEmployee().getId().equals(emp.getId())
                                && l.getStatus() == AttendanceStatus.ON_TIME)
                        .count();

                double rate = totalLogs > 0 ? (double) onTimeLogs / totalLogs * 100 : 100;
                row.createCell(4).setCellValue(String.format("%.2f%%", rate));
            }

            for (int i = 0; i < columns.length; i++)
                sheet.autoSizeColumn(i);

            workbook.write(out);
            return out.toByteArray();
        }
    }

    // --- XUẤT EXCEL: DANH SÁCH CÔNG VIỆC PHÒNG BAN ---
    public byte[] exportTasksByDepartmentToExcel(Long departmentId) throws Exception {
        List<Task> tasks;
        if (departmentId != null) {
            tasks = taskRepo.findAll().stream()
                    .filter(t -> t.getDepartment() != null && t.getDepartment().getId().equals(departmentId))
                    .collect(Collectors.toList());
        } else {
            tasks = taskRepo.findAll();
        }

        try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet("Danh sách Công việc");

            CellStyle headerStyle = workbook.createCellStyle();
            org.apache.poi.ss.usermodel.Font headerFont = workbook.createFont();
            headerFont.setBold(true);
            headerStyle.setFont(headerFont);

            Row headerRow = sheet.createRow(0);
            String[] columns = { "ID", "Tiêu đề", "Người phụ trách", "Phòng ban", "Trạng thái", "Tiến độ", "Hạn chót" };
            for (int i = 0; i < columns.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(columns[i]);
                cell.setCellStyle(headerStyle);
            }

            int rowIdx = 1;
            for (Task t : tasks) {
                Row row = sheet.createRow(rowIdx++);
                row.createCell(0).setCellValue(t.getId());
                row.createCell(1).setCellValue(t.getTitle());
                row.createCell(2).setCellValue(t.getAssignee() != null ? t.getAssignee().getFullName() : "Chưa giao");
                row.createCell(3).setCellValue(t.getDepartment() != null ? t.getDepartment().getName() : "");
                row.createCell(4).setCellValue(t.getStatus().name());
                row.createCell(5).setCellValue(t.getProgress() + "%");
                row.createCell(6).setCellValue(t.getDueDate() != null ? t.getDueDate().toString() : "");
            }

            for (int i = 0; i < columns.length; i++)
                sheet.autoSizeColumn(i);
            workbook.write(out);
            return out.toByteArray();
        }
    }

    // --- XUẤT PDF: BÁO CÁO KPI ---
    public byte[] exportKpiToPdf(Long periodId) throws Exception {
        KpiPeriod period = kpiPeriodRepo.findById(periodId).orElseThrow();
        List<KpiScore> scores = kpiScoreRepo.findAll().stream()
                .filter(s -> s.getPeriod().getId().equals(periodId))
                .collect(Collectors.toList());

        Document document = new Document();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PdfWriter.getInstance(document, out);
        document.open();

        // Sử dụng font Arial hệ thống Windows để hỗ trợ Tiếng Việt
        BaseFont bf = BaseFont.createFont("C:/Windows/Fonts/arial.ttf", BaseFont.IDENTITY_H, BaseFont.EMBEDDED);
        com.itextpdf.text.Font titleFont = new com.itextpdf.text.Font(bf, 18, com.itextpdf.text.Font.BOLD);
        com.itextpdf.text.Font headerFont = new com.itextpdf.text.Font(bf, 12, com.itextpdf.text.Font.BOLD);
        com.itextpdf.text.Font normalFont = new com.itextpdf.text.Font(bf, 12, com.itextpdf.text.Font.NORMAL);

        Paragraph title = new Paragraph("BÁO CÁO ĐÁNH GIÁ KPI: " + period.getName(), titleFont);
        title.setAlignment(Element.ALIGN_CENTER);
        title.setSpacingAfter(20);
        document.add(title);

        PdfPTable table = new PdfPTable(6);
        table.setWidthPercentage(100);
        table.setSpacingBefore(10f);

        String[] headers = { "Mã NV", "Họ Tên", "Điểm CC", "Điểm Task", "Điểm 360", "Tổng Điểm" };
        for (String h : headers) {
            PdfPCell cell = new PdfPCell(new Phrase(h, headerFont));
            cell.setHorizontalAlignment(Element.ALIGN_CENTER);
            cell.setPadding(5);
            table.addCell(cell);
        }

        for (KpiScore s : scores) {
            table.addCell(new Phrase(s.getEmployee().getEmployeeCode(), normalFont));
            table.addCell(new Phrase(s.getEmployee().getFullName(), normalFont));
            table.addCell(new Phrase(String.format("%.2f", s.getAttendanceScore()), normalFont));
            table.addCell(new Phrase(String.format("%.2f", s.getTaskScore()), normalFont));
            table.addCell(new Phrase(String.format("%.2f", s.getPeerReviewScore()), normalFont));

            PdfPCell totalCell = new PdfPCell(new Phrase(String.format("%.2f", s.getTotalScore()), headerFont));
            table.addCell(totalCell);
        }

        document.add(table);
        document.close();
        return out.toByteArray();
    }

    // --- XUẤT PDF: BIÊN BẢN CUỘC HỌP ---
    public byte[] exportMeetingMinutesToPdf(Long meetingId) throws Exception {
        Meeting meeting = meetingRepo.findById(meetingId).orElseThrow();

        Document document = new Document();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        PdfWriter.getInstance(document, out);
        document.open();

        BaseFont bf = BaseFont.createFont("C:/Windows/Fonts/arial.ttf", BaseFont.IDENTITY_H, BaseFont.EMBEDDED);
        com.itextpdf.text.Font titleFont = new com.itextpdf.text.Font(bf, 16, com.itextpdf.text.Font.BOLD);
        com.itextpdf.text.Font headerFont = new com.itextpdf.text.Font(bf, 12, com.itextpdf.text.Font.BOLD);
        com.itextpdf.text.Font normalFont = new com.itextpdf.text.Font(bf, 12, com.itextpdf.text.Font.NORMAL);

        Paragraph title = new Paragraph("BIÊN BẢN CUỘC HỌP", titleFont);
        title.setAlignment(Element.ALIGN_CENTER);
        title.setSpacingAfter(20);
        document.add(title);

        document.add(new Paragraph("Tiêu đề: " + meeting.getTitle(), headerFont));
        document.add(new Paragraph(
                "Thời gian bắt đầu: "
                        + meeting.getScheduledAt().format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")),
                normalFont));
        document.add(new Paragraph("Thời gian kết thúc: " + meeting.getScheduledAt()
                .plusMinutes(meeting.getDurationMinutes()).format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")),
                normalFont));
        document.add(new Paragraph("Người chủ trì: " + meeting.getOrganizer().getFullName(), normalFont));
        document.add(new Paragraph("Nền tảng: Jitsi Meet", normalFont));

        document.add(new Paragraph("\nNỘI DUNG / BIÊN BẢN (NOTES):", headerFont));
        Paragraph notes = new Paragraph(
                meeting.getMeetingNotes() != null && !meeting.getMeetingNotes().isEmpty() ? meeting.getMeetingNotes()
                        : "(Chưa có nội dung ghi chú)",
                normalFont);
        notes.setSpacingBefore(10);
        document.add(notes);

        document.close();
        return out.toByteArray();
    }
}
