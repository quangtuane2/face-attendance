package com.example.attendance.controller;
import com.example.attendance.service.WorkdayService;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;

@RestController @RequestMapping("/api/workdays")
public class WorkdayController {
    private final WorkdayService service;
    public WorkdayController(WorkdayService service) { this.service=service; }
    @GetMapping("/calendar") public Object calendar(@RequestParam LocalDate from,@RequestParam LocalDate to) { return service.calendar(from,to); }
    @PostMapping("/adjustments") public Object correct(@RequestBody WorkdayService.Correction request) { return service.correct(request); }
    @GetMapping("/adjustments") public Object history(@RequestParam Long employeeId,@RequestParam LocalDate date) { return service.history(employeeId,date); }
    @GetMapping("/leaves") public Object leaves() { return service.requests(); }
    @PostMapping("/leaves") public Object submit(@RequestBody WorkdayService.LeaveInput request) { return service.submit(request); }
    @PatchMapping("/leaves/{id}") public Object decide(@PathVariable Long id,@RequestBody WorkdayService.Decision request) { return service.decide(id,request); }
    @PostMapping("/leaves/{id}/cancel") public Object cancel(@PathVariable Long id) { return service.cancel(id); }
}
