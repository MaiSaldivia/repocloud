package cl.duoc.msreport.consumer;

import cl.duoc.msreport.model.OrderMetric;
import cl.duoc.msreport.model.ProductSalesMetric;
import cl.duoc.msreport.repository.OrderMetricRepository;
import cl.duoc.msreport.repository.ProductSalesMetricRepository;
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

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

@Component
public class ReportKafkaConsumer {

    private static final Logger log = LoggerFactory.getLogger(ReportKafkaConsumer.class);

    @Autowired
    private OrderMetricRepository orderMetricRepository;

    @Autowired
    private ProductSalesMetricRepository productSalesMetricRepository;

    @Autowired
    private KafkaTemplate<String, String> kafkaTemplate;

    @Value("${kafka.topics.orders-dlt:orders.events.DLT}")
    private String ordersDltTopic;

    private final ObjectMapper mapper = new ObjectMapper().registerModule(new JavaTimeModule());
    private final Set<String> processedEventIds = new HashSet<>();

    @KafkaListener(topics = "${kafka.topics.orders-events:orders.events}", groupId = "cg-report")
    public void consumeOrderEvent(String payload) {
        try {
            JsonNode node = mapper.readTree(payload);

            String eventId = node.hasNonNull("eventId") ? node.get("eventId").asText() : null;
            if (eventId != null && processedEventIds.contains(eventId)) {
                return;
            }

            if (!node.hasNonNull("orderId")) {
                throw new IllegalArgumentException("Evento sin orderId válido");
            }

            Long orderId = node.get("orderId").asLong();
            String eventType = node.hasNonNull("eventType") ? node.get("eventType").asText() : "OrderUpdated";
            String status = node.hasNonNull("status") ? node.get("status").asText() : "CREADO";
            LocalDateTime eventTime = parseDate(node.get("timestamp"), LocalDateTime.now());

            OrderMetric metric = orderMetricRepository.findById(orderId).orElseGet(() -> {
                OrderMetric m = new OrderMetric();
                m.setOrderId(orderId);
                m.setCreatedAt(parseDate(node.get("orderCreatedAt"), eventTime));
                m.setInvoiced(false);
                return m;
            });

            if (node.hasNonNull("customerEmail")) {
                metric.setCustomerEmail(node.get("customerEmail").asText());
            }
            if (node.hasNonNull("totalAmount")) {
                metric.setTotalAmount(node.get("totalAmount").asDouble());
            }
            if (node.hasNonNull("quantity")) {
                metric.setQuantity(node.get("quantity").asInt());
            }
            if (node.hasNonNull("itemDescription")) {
                metric.setItemDescription(node.get("itemDescription").asText());
            }
            if (node.hasNonNull("invoiceNumber") && !node.get("invoiceNumber").asText().isBlank()) {
                metric.setInvoiced(true);
            }

            metric.setCurrentStatus(status);
            metric.setLastUpdatedAt(eventTime);

            if ("OrderCreated".equalsIgnoreCase(eventType)) {
                metric.setCreatedAt(parseDate(node.get("orderCreatedAt"), eventTime));
                actualizarRankingProductos(node.get("items"));
            }

            if ("ENTREGADO".equalsIgnoreCase(status) || "OrderDelivered".equalsIgnoreCase(eventType)) {
                metric.setDeliveredAt(eventTime);
                if (metric.getCreatedAt() != null) {
                    long seconds = Math.max(1, Duration.between(metric.getCreatedAt(), eventTime).getSeconds());
                    double minutes = Math.round((seconds / 60.0) * 100.0) / 100.0;
                    metric.setLeadTimeMinutes(minutes);
                }
            }

            orderMetricRepository.save(metric);
            if (eventId != null) {
                processedEventIds.add(eventId);
            }

            log.info("[REPORT] Proyección actualizada -> orderId={}, status={}, leadTimeMin={}",
                    orderId, status, metric.getLeadTimeMinutes());

        } catch (Exception e) {
            log.error("[REPORT-ERROR] Evento fallido enviado a {}: {} | Error: {}", ordersDltTopic, payload, e.getMessage());
            try {
                String dltMsg = mapper.writeValueAsString(Map.of(
                        "originalPayload", payload,
                        "error", e.getMessage(),
                        "consumer", "ms-pedidos360-report",
                        "failedAt", LocalDateTime.now().toString()
                ));
                kafkaTemplate.send(ordersDltTopic, dltMsg);
            } catch (Exception dltEx) {
                log.error("[REPORT-DLT-FAIL] Error enviando a DLT: {}", dltEx.getMessage());
            }
        }
    }

    private void actualizarRankingProductos(JsonNode itemsNode) {
        if (itemsNode == null || !itemsNode.isArray()) return;
        for (JsonNode item : itemsNode) {
            String name = item.hasNonNull("productName") ? item.get("productName").asText() : "Producto";
            long qty = item.hasNonNull("quantity") ? item.get("quantity").asLong() : 1L;
            double price = item.hasNonNull("unitPrice") ? item.get("unitPrice").asDouble() : 0.0;

            ProductSalesMetric prodMetric = productSalesMetricRepository.findById(name)
                    .orElse(new ProductSalesMetric(name, 0L, 0.0));
            prodMetric.setTotalUnitsSold(prodMetric.getTotalUnitsSold() + qty);
            prodMetric.setTotalRevenue(prodMetric.getTotalRevenue() + (qty * price));
            productSalesMetricRepository.save(prodMetric);
        }
    }

    private LocalDateTime parseDate(JsonNode node, LocalDateTime fallback) {
        if (node == null || node.isNull()) return fallback;
        try {
            return LocalDateTime.parse(node.asText());
        } catch (Exception e) {
            return fallback;
        }
    }
}