package cl.duoc.msaudit.consumer;

import cl.duoc.msaudit.model.AuditLog;
import cl.duoc.msaudit.repository.AuditLogRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

@Component
public class AuditKafkaConsumer {

    private static final Logger log = LoggerFactory.getLogger(AuditKafkaConsumer.class);

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private KafkaTemplate<String, String> kafkaTemplate;

    @Value("${kafka.topics.audit-dlt:audit.timeline.DLT}")
    private String auditDltTopic;

    private final ObjectMapper mapper = new ObjectMapper().registerModule(new JavaTimeModule());

    @KafkaListener(topics = "${kafka.topics.audit-timeline:audit.timeline}", groupId = "cg-audit")
    public void consumeAuditEvent(String payload) {
        try {
            JsonNode node = mapper.readTree(payload);

            String eventId = node.hasNonNull("eventId") ? node.get("eventId").asText() : UUID.randomUUID().toString();
            if (auditLogRepository.existsByEventId(eventId)) {
                log.info("[AUDIT] Evento duplicado ignorado (idempotencia): {}", eventId);
                return;
            }

            AuditLog entity = new AuditLog();
            entity.setEventId(eventId);
            entity.setEntityType(node.hasNonNull("entityType") ? node.get("entityType").asText() : "ORDER");
            entity.setEntityId(node.hasNonNull("entityId") ? node.get("entityId").asText() : "N/A");
            entity.setAction(node.hasNonNull("action") ? node.get("action").asText() : "UNKNOWN");
            entity.setActor(node.hasNonNull("actor") ? node.get("actor").asText() : "sistema@pedidos360.cl");
            entity.setSource(node.hasNonNull("source") ? node.get("source").asText() : "ms-pedidos360-orders");
            entity.setDetails(node.hasNonNull("details") ? node.get("details").asText() : payload);

            if (node.hasNonNull("timestamp")) {
                try {
                    entity.setTimestamp(LocalDateTime.parse(node.get("timestamp").asText()));
                } catch (Exception e) {
                    entity.setTimestamp(LocalDateTime.now());
                }
            } else {
                entity.setTimestamp(LocalDateTime.now());
            }

            auditLogRepository.save(entity);
            log.info("[AUDIT] Registro guardado -> entityId={}, action={}, actor={}", entity.getEntityId(), entity.getAction(), entity.getActor());

        } catch (Exception e) {
            log.error("[AUDIT-ERROR] Payload defectuoso enviado a {}: {} | Error: {}", auditDltTopic, payload, e.getMessage());
            try {
                String dltPayload = mapper.writeValueAsString(Map.of(
                        "originalPayload", payload,
                        "error", e.getMessage(),
                        "consumer", "ms-pedidos360-audit",
                        "failedAt", LocalDateTime.now().toString()
                ));
                kafkaTemplate.send(auditDltTopic, dltPayload);
            } catch (Exception dltEx) {
                log.error("[AUDIT-DLT-FAIL] No se pudo enviar a DLT: {}", dltEx.getMessage());
            }
        }
    }
}