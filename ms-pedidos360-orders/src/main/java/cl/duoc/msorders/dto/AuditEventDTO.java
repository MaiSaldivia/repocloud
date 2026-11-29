package cl.duoc.msorders.dto;

import java.time.LocalDateTime;
import java.util.UUID;

public class AuditEventDTO {
    private String eventId;
    private LocalDateTime timestamp;
    private String entityType; // ORDER
    private String entityId;
    private String action;     // OrderCreated, OrderAccepted, etc.
    private String actor;      // Correo del cliente o usuario que ejecutó la acción
    private String source;     // ms-pedidos360-orders
    private String details;

    public AuditEventDTO() {
        this.eventId = UUID.randomUUID().toString();
        this.timestamp = LocalDateTime.now();
        this.source = "ms-pedidos360-orders";
    }

    public AuditEventDTO(String entityType, String entityId, String action, String actor, String details) {
        this();
        this.entityType = entityType;
        this.entityId = entityId;
        this.action = action;
        this.actor = actor;
        this.details = details;
    }

    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }
    public LocalDateTime getTimestamp() { return timestamp; }
    public void setTimestamp(LocalDateTime timestamp) { this.timestamp = timestamp; }
    public String getEntityType() { return entityType; }
    public void setEntityType(String entityType) { this.entityType = entityType; }
    public String getEntityId() { return entityId; }
    public void setEntityId(String entityId) { this.entityId = entityId; }
    public String getAction() { return action; }
    public void setAction(String action) { this.action = action; }
    public String getActor() { return actor; }
    public void setActor(String actor) { this.actor = actor; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public String getDetails() { return details; }
    public void setDetails(String details) { this.details = details; }
}