package com.example.attendance;

import com.example.attendance.entity.*;
import com.example.attendance.repository.*;
import com.example.attendance.service.WorkdayService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.jdbc.core.JdbcTemplate;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT, properties={
    "spring.datasource.url=jdbc:h2:mem:workdays;MODE=MySQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa", "spring.datasource.password=",
    "spring.jpa.database-platform=org.hibernate.dialect.H2Dialect", "spring.jpa.hibernate.ddl-auto=create-drop",
    "spring.task.scheduling.enabled=false"
})
class WorkdayApiTest {
    @Autowired TestRestTemplate client;
    @Autowired EmployeeRepository employees;
    @Autowired DepartmentRepository departments;
    @Autowired ShiftRepository shifts;
    @Autowired UserRepository users;
    @Autowired PasswordEncoder passwords;
    @Autowired JdbcTemplate jdbc;
    @org.junit.jupiter.api.BeforeEach void httpClient() {
        client.getRestTemplate().setRequestFactory(new org.springframework.http.client.JdkClientHttpRequestFactory());
    }
    @Test void employeeRequestAdminApprovalCalendarCorrectionAndKpiAreConsistent() {
        var department=new Department();department.setName("Phòng kiểm thử");department=departments.save(department);
        var shift=new Shift();shift.setName("Hành chính");shift.setCheckInTime(LocalTime.of(7,30));shift.setCheckOutTime(LocalTime.of(17,30));shift=shifts.save(shift);
        var employee=new Employee();employee.setFullName("Nhân viên kiểm thử");employee.setEmployeeCode("TEST001");employee.setDepartment(department);employee.setShift(shift);employee=employees.save(employee);
        LocalDate day=LocalDate.now(WorkdayService.ZONE).minusDays(1);
        while(!WorkdayService.weekday(day)) day=day.minusDays(1);
        jdbc.update("update employees set created_at=? where id=?",day.minusDays(30).atStartOfDay(),employee.getId());
        var user=new User();user.setUsername("workday-test");user.setPassword(passwords.encode("test-password"));user.setRole(UserRole.CHUYEN_VIEN);user.setEmployee(employee);users.save(user);
        var admin=users.findByUsername("admin").orElseThrow();admin.setPassword(passwords.encode("admin-test"));users.save(admin);
        String employeeToken=login("workday-test","test-password"),adminToken=login("admin","admin-test");
        assertEquals(403,request(HttpMethod.GET,"/api/users",null,employeeToken).getStatusCode().value());
        var leave=request(HttpMethod.POST,"/api/workdays/leaves",Map.of("startDate",day.toString(),"endDate",day.toString(),"reason","Nghỉ ốm"),employeeToken);
        assertEquals(200,leave.getStatusCode().value(),leave.toString());
        var id=((Map<?,?>)leave.getBody()).get("id");
        assertEquals(409,request(HttpMethod.POST,"/api/workdays/leaves",Map.of("startDate",day.toString(),"endDate",day.toString(),"reason","Trùng"),employeeToken).getStatusCode().value());
        var decision=Map.of("status","APPROVED","note","Đã kiểm tra đơn");
        assertEquals(403,request(HttpMethod.PATCH,"/api/workdays/leaves/"+id,decision,employeeToken).getStatusCode().value());
        assertEquals(200,request(HttpMethod.PATCH,"/api/workdays/leaves/"+id,decision,adminToken).getStatusCode().value());
        String path="/api/workdays/calendar?from="+day+"&to="+day;
        assertEquals("EXCUSED_ABSENCE",calendarStatus(path,employeeToken));
        var correction=Map.of("employeeId",employee.getId(),"date",day.toString(),"status","PRESENT","checkIn","08:00","checkOut","18:00","reason","Đi làm thực tế, bổ sung chấm công");
        assertEquals(403,request(HttpMethod.POST,"/api/workdays/adjustments",correction,employeeToken).getStatusCode().value());
        assertEquals(200,request(HttpMethod.POST,"/api/workdays/adjustments",correction,adminToken).getStatusCode().value());
        assertEquals("LATE",calendarStatus(path,employeeToken));
        var history=request(HttpMethod.GET,"/api/workdays/adjustments?employeeId="+employee.getId()+"&date="+day,null,adminToken);
        assertEquals(1,((List<?>)history.getBody()).size());
        assertEquals(0,jdbc.queryForObject("select count(*) from attendance_logs",Integer.class));
        var period=request(HttpMethod.POST,"/api/kpi/periods",Map.of("name","Test","startDate",day.toString(),"endDate",day.toString()),adminToken);
        var periodId=((Map<?,?>)period.getBody()).get("id");
        assertEquals(200,request(HttpMethod.POST,"/api/kpi/periods/"+periodId+"/calculate",Map.of(),adminToken).getStatusCode().value());
        var scores=(List<?>)request(HttpMethod.GET,"/api/kpi/periods/"+periodId+"/scores",null,employeeToken).getBody();
        assertEquals(1,scores.size());assertNull(((Map<?,?>)scores.get(0)).get("taskScore"));
        assertEquals(60.0,((Number)((Map<?,?>)scores.get(0)).get("totalScore")).doubleValue());
        var periods=(List<?>)request(HttpMethod.GET,"/api/kpi/periods",null,employeeToken).getBody();
        assertFalse(((Map<?,?>)periods.get(0)).containsKey("scores"));
        var task=request(HttpMethod.POST,"/api/tasks",Map.of("title","Việc cần duyệt","creatorId",employee.getId(),"assigneeId",employee.getId()),adminToken);
        assertEquals(200,task.getStatusCode().value());
        var taskId=((Map<?,?>)task.getBody()).get("id");
        assertEquals(403,request(HttpMethod.PATCH,"/api/tasks/"+taskId+"/status",Map.of("status","DONE"),employeeToken).getStatusCode().value());
        var progress=request(HttpMethod.PATCH,"/api/tasks/"+taskId+"/progress",Map.of("progress",100),employeeToken);
        assertEquals("REVIEW",((Map<?,?>)progress.getBody()).get("status"));
        assertNull(((Map<?,?>)progress.getBody()).get("completedAt"));
        assertEquals(200,request(HttpMethod.PATCH,"/api/tasks/"+taskId+"/status",Map.of("status","DONE"),adminToken).getStatusCode().value());
    }
    private String login(String name,String password) {
        var result=client.postForEntity("/api/auth/login",Map.of("username",name,"password",password),Map.class);
        assertEquals(200,result.getStatusCode().value());return (String)result.getBody().get("token");
    }
    private ResponseEntity<Object> request(HttpMethod method,String path,Object body,String token) {
        var headers=new HttpHeaders();headers.setBearerAuth(token);headers.setContentType(MediaType.APPLICATION_JSON);
        return client.exchange(path,method,new HttpEntity<>(body,headers),Object.class);
    }
    private String calendarStatus(String path,String token) {
        var rows=(List<?>)request(HttpMethod.GET,path,null,token).getBody();
        assertEquals(1,rows.size());var days=(List<?>)((Map<?,?>)rows.get(0)).get("days");return (String)((Map<?,?>)days.get(0)).get("status");
    }
}
