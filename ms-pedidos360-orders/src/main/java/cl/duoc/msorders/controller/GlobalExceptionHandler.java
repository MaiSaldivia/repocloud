package cl.duoc.msorders.controller;

import cl.duoc.msorders.dto.AuditEventDTO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;

import java.time.LocalDateTime;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @Autowired
    private KafkaTemplate<String, Object> kafkaTemplate;

    @Value("${kafka.topics.audit-timeline:audit.timeline}")
    private String auditTopic;

    @Value("${kafka.topics.audit-dlt:audit.timeline.DLT}")
    private String auditDltTopic;

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<?> handleMalformedJson(HttpMessageNotReadableException ex, WebRequest request) {
        String actor = request.getHeader("X-User-Email") != null ? request.getHeader("X-User-Email") : "postman-client";
        String errorDetail = "Payload JSON mal formado en " + request.getDescription(false) + ": " + ex.getMostSpecificCause().getMessage();

        AuditEventDTO audit = new AuditEventDTO("ORDER", "INVALID_PAYLOAD", "OrderBadRequest", actor, errorDetail);
        kafkaTemplate.send(auditTopic, "INVALID", audit);

        Map<String, Object> dltRecord = Map.of(
                "source", "ms-pedidos360-orders",
                "endpoint", request.getDescription(false),
                "error", ex.getMostSpecificCause().getMessage(),
                "timestamp", LocalDateTime.now().toString()
        );
        kafkaTemplate.send(auditDltTopic, "INVALID", dltRecord);

        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", "JSON mal formado", "detalle", ex.getMostSpecificCause().getMessage()));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<?> handleGeneralError(Exception ex, WebRequest request) {
        String actor = request.getHeader("X-User-Email") != null ? request.getHeader("X-User-Email") : "postman-client";
        String errorDetail = "Error procesando peticion en " + request.getDescription(false) + ": " + ex.getMessage();

        AuditEventDTO audit = new AuditEventDTO("ORDER", "ERROR", "OrderRequestFailed", actor, errorDetail);
        kafkaTemplate.send(auditTopic, "ERROR", audit);

        Map<String, Object> dltRecord = Map.of(
                "source", "ms-pedidos360-orders",
                "endpoint", request.getDescription(false),
                "error", ex.getMessage() != null ? ex.getMessage() : "Error desconocido",
                "timestamp", LocalDateTime.now().toString()
        );
        kafkaTemplate.send(auditDltTopic, "ERROR", dltRecord);

        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", "Error al procesar la orden", "detalle", ex.getMessage() != null ? ex.getMessage() : "Error desconocido"));
    }
}