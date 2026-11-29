package cl.duoc.msaudit.controller;

import cl.duoc.msaudit.model.AuditLog;
import cl.duoc.msaudit.repository.AuditLogRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/audit")
public class AuditController {

    @Autowired
    private AuditLogRepository auditLogRepository;

    @GetMapping
    public List<AuditLog> getAuditLogs(
            @RequestParam(required = false) String actor,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String entityId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to) {

        String cleanActor = (actor != null && !actor.isBlank()) ? actor : null;
        String cleanAction = (action != null && !action.isBlank()) ? action : null;
        String cleanEntityId = (entityId != null && !entityId.isBlank()) ? entityId : null;

        if (cleanActor == null && cleanAction == null && cleanEntityId == null && from == null && to == null) {
            return auditLogRepository.findAllByOrderByTimestampDesc();
        }
        return auditLogRepository.searchAuditLogs(cleanActor, cleanAction, cleanEntityId, from, to);
    }

    @GetMapping("/order/{orderId}")
    public List<AuditLog> getTimelineByOrder(@PathVariable String orderId) {
        return auditLogRepository.findByEntityIdOrderByTimestampAsc(orderId);
    }
}