package cl.duoc.msbff.controller;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.util.Map;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class KafkaOpsController {

    @Value("${services.audit.url:http://172.31.20.23:8084}")
    private String auditUrl;

    @Value("${services.report.url:http://172.31.20.23:8085}")
    private String reportUrl;

    @Value("${services.kafka-admin.url:http://172.31.20.23:8086}")
    private String kafkaAdminUrl;

    private final RestTemplate restTemplate = new RestTemplate();

    // ================= AUDITORÍA (/api/audit/*) =================
    @GetMapping("/audit")
    public ResponseEntity<String> getAuditLogs(
            @RequestParam(required = false) String actor,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String entityId,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to) {

        UriComponentsBuilder builder = UriComponentsBuilder.fromHttpUrl(auditUrl + "/api/audit");
        if (actor != null && !actor.isBlank()) builder.queryParam("actor", actor);
        if (action != null && !action.isBlank()) builder.queryParam("action", action);
        if (entityId != null && !entityId.isBlank()) builder.queryParam("entityId", entityId);
        if (from != null && !from.isBlank()) builder.queryParam("from", from);
        if (to != null && !to.isBlank()) builder.queryParam("to", to);

        return forwardGet(builder.toUriString());
    }

    @GetMapping("/audit/order/{orderId}")
    public ResponseEntity<String> getAuditByOrder(@PathVariable String orderId) {
        return forwardGet(auditUrl + "/api/audit/order/" + orderId);
    }

    // ================= REPORTERÍA Y KPIs (/api/report/*) =================
    @GetMapping("/report/kpis")
    public ResponseEntity<String> getKpis(@RequestParam(defaultValue = "all") String range) {
        return forwardGet(reportUrl + "/api/report/kpis?range=" + range);
    }

    @GetMapping("/report/top-products")
    public ResponseEntity<String> getTopProducts() {
        return forwardGet(reportUrl + "/api/report/top-products");
    }

    // ================= KAFKA ADMIN (/api/kafka-admin/*) =================
    @GetMapping("/kafka-admin/cluster")
    public ResponseEntity<String> getKafkaCluster() {
        return forwardGet(kafkaAdminUrl + "/api/kafka-admin/cluster");
    }

    @GetMapping("/kafka-admin/topics")
    public ResponseEntity<String> getKafkaTopics() {
        return forwardGet(kafkaAdminUrl + "/api/kafka-admin/topics");
    }

    @PostMapping("/kafka-admin/topics")
    public ResponseEntity<String> createKafkaTopic(@RequestBody Map<String, Object> body) {
        return forwardBody(kafkaAdminUrl + "/api/kafka-admin/topics", HttpMethod.POST, body);
    }

    @PutMapping("/kafka-admin/topics/{name}/config")
    public ResponseEntity<String> updateKafkaTopicConfig(@PathVariable String name, @RequestBody Map<String, String> body) {
        return forwardBody(kafkaAdminUrl + "/api/kafka-admin/topics/" + name + "/config", HttpMethod.PUT, body);
    }

    @DeleteMapping("/kafka-admin/topics/{name}")
    public ResponseEntity<String> deleteKafkaTopic(@PathVariable String name) {
        return forwardBody(kafkaAdminUrl + "/api/kafka-admin/topics/" + name, HttpMethod.DELETE, null);
    }

    @GetMapping("/kafka-admin/consumer-groups")
    public ResponseEntity<String> getKafkaConsumerGroups() {
        return forwardGet(kafkaAdminUrl + "/api/kafka-admin/consumer-groups");
    }

    @DeleteMapping("/kafka-admin/consumer-groups/{groupId}")
    public ResponseEntity<String> deleteKafkaConsumerGroup(@PathVariable String groupId) {
        return forwardBody(kafkaAdminUrl + "/api/kafka-admin/consumer-groups/" + groupId, HttpMethod.DELETE, null);
    }

    @GetMapping("/kafka-admin/rabbitmq/queues")
    public ResponseEntity<String> getRabbitQueues() {
        return forwardGet(kafkaAdminUrl + "/api/kafka-admin/rabbitmq/queues");
    }

    private ResponseEntity<String> forwardGet(String url) {
        try {
            ResponseEntity<String> res = restTemplate.getForEntity(url, String.class);
            return ResponseEntity.status(res.getStatusCode()).contentType(MediaType.APPLICATION_JSON).body(res.getBody());
        } catch (Exception e) {
            return ResponseEntity.status(502).contentType(MediaType.APPLICATION_JSON)
                    .body("{\"error\":\"Servicio no disponible: " + e.getMessage().replace("\"", "'") + "\"}");
        }
    }

    private ResponseEntity<String> forwardBody(String url, HttpMethod method, Object body) {
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            HttpEntity<Object> entity = new HttpEntity<>(body, headers);
            ResponseEntity<String> res = restTemplate.exchange(url, method, entity, String.class);
            return ResponseEntity.status(res.getStatusCode()).contentType(MediaType.APPLICATION_JSON).body(res.getBody());
        } catch (Exception e) {
            return ResponseEntity.status(400).contentType(MediaType.APPLICATION_JSON)
                    .body("{\"error\":\"" + e.getMessage().replace("\"", "'") + "\"}");
        }
    }
}