package cl.duoc.msorders.service;

import cl.duoc.msorders.dto.AuditEventDTO;
import cl.duoc.msorders.dto.OrderEventDTO;
import cl.duoc.msorders.model.Order;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class KafkaEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(KafkaEventPublisher.class);

    @Autowired
    private KafkaTemplate<String, Object> kafkaTemplate;

    @Value("${kafka.topics.orders-events:orders.events}")
    private String ordersEventsTopic;

    @Value("${kafka.topics.audit-timeline:audit.timeline}")
    private String auditTimelineTopic;

    public void publishOrderEvent(Order order, String eventType, String previousStatus, String actorEmail, String details) {
        try {
            String key = String.valueOf(order.getId());

            OrderEventDTO event = new OrderEventDTO();
            event.setEventType(eventType);
            event.setOrderId(order.getId());
            event.setCustomerEmail(order.getCustomerEmail());
            event.setStatus(order.getStatus());
            event.setPreviousStatus(previousStatus);
            event.setTotalAmount(order.getTotalAmount() != null ? order.getTotalAmount().doubleValue() : 0.0);
            event.setQuantity(order.getQuantity());
            event.setItemDescription(order.getItemDescription());
            event.setInvoiceNumber(order.getInvoiceNumber());
            event.setOrderCreatedAt(order.getCreatedAt());

            if (order.getItems() != null) {
                List<OrderEventDTO.OrderItemSummary> itemSummaries = order.getItems().stream()
                        .map(i -> new OrderEventDTO.OrderItemSummary(
                                i.getProductId(),
                                i.getProductName(),
                                i.getQuantity(),
                                i.getUnitPrice() != null ? i.getUnitPrice().doubleValue() : 0.0
                        ))
                        .collect(Collectors.toList());
                event.setItems(itemSummaries);
            } else {
                event.setItems(Collections.emptyList());
            }

            kafkaTemplate.send(ordersEventsTopic, key, event);
            log.info("[KAFKA] Evento publicado en '{}' -> key={}, type={}, status={}", ordersEventsTopic, key, eventType, order.getStatus());

            String actor = (actorEmail != null && !actorEmail.isBlank())
                    ? actorEmail
                    : (order.getCustomerEmail() != null ? order.getCustomerEmail() : "sistema@pedidos360.cl");

            AuditEventDTO audit = new AuditEventDTO("ORDER", key, eventType, actor, details);
            kafkaTemplate.send(auditTimelineTopic, key, audit);
            log.info("[KAFKA] Auditoría publicada en '{}' -> key={}, action={}, actor={}", auditTimelineTopic, key, eventType, actor);

        } catch (Exception e) {
            log.error("[KAFKA] Error publicando evento {} para pedido #{}: {}", eventType, order.getId(), e.getMessage());
        }
    }

    public String mapStatusToEventType(String status) {
        if (status == null) return "OrderUpdated";
        switch (status.toUpperCase()) {
            case "CREADO": return "OrderCreated";
            case "ACEPTADO": return "OrderAccepted";
            case "EN_PREPARACION": return "OrderPreparing";
            case "DESPACHADO": return "OrderDispatched";
            case "ENTREGADO": return "OrderDelivered";
            case "CANCELADO": return "OrderCancelled";
            default: return "OrderUpdated";
        }
    }
}