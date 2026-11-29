package cl.duoc.mskafkaadmin.controller;

import cl.duoc.mskafkaadmin.service.KafkaAdminService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestTemplate;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Map;

@RestController
@RequestMapping("/api/kafka-admin")
public class KafkaAdminController {

    @Autowired
    private KafkaAdminService kafkaAdminService;

    @Value("${rabbitmq.management.url:http://172.31.18.41:15672/api}")
    private String rabbitMgmtUrl;

    @Value("${rabbitmq.management.username:guest}")
    private String rabbitUser;

    @Value("${rabbitmq.management.password:guest}")
    private String rabbitPass;

    private final RestTemplate restTemplate = new RestTemplate();

    @GetMapping("/cluster")
    public ResponseEntity<?> getCluster() {
        try {
            return ResponseEntity.ok(kafkaAdminService.getClusterOverview());
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/topics")
    public ResponseEntity<?> listTopics() {
        try {
            return ResponseEntity.ok(kafkaAdminService.listTopics());
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/topics")
    public ResponseEntity<?> createTopic(@RequestBody Map<String, Object> body) {
        try {
            String name = (String) body.get("name");
            int partitions = body.get("partitions") != null ? ((Number) body.get("partitions")).intValue() : 3;
            short replicationFactor = body.get("replicationFactor") != null
                    ? ((Number) body.get("replicationFactor")).shortValue() : (short) 3;
            String cleanupPolicy = (String) body.getOrDefault("cleanupPolicy", "delete");
            String retentionMs = String.valueOf(body.getOrDefault("retentionMs", "432000000"));

            return ResponseEntity.ok(kafkaAdminService.createTopic(name, partitions, replicationFactor, cleanupPolicy, retentionMs));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PutMapping("/topics/{name}/config")
    public ResponseEntity<?> updateTopicConfig(@PathVariable String name, @RequestBody Map<String, String> body) {
        try {
            return ResponseEntity.ok(kafkaAdminService.updateTopicConfig(
                    name,
                    body.get("cleanupPolicy"),
                    body.get("retentionMs")
            ));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @DeleteMapping("/topics/{name}")
    public ResponseEntity<?> deleteTopic(@PathVariable String name) {
        try {
            return ResponseEntity.ok(kafkaAdminService.deleteTopic(name));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/consumer-groups")
    public ResponseEntity<?> listConsumerGroups() {
        try {
            return ResponseEntity.ok(kafkaAdminService.listConsumerGroups());
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }

    @DeleteMapping("/consumer-groups/{groupId}")
    public ResponseEntity<?> deleteConsumerGroup(@PathVariable String groupId) {
        try {
            return ResponseEntity.ok(kafkaAdminService.deleteConsumerGroup(groupId));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    // Endpoint complementario para administrar colas de RabbitMQ vía Management API
    @GetMapping("/rabbitmq/queues")
    public ResponseEntity<?> listRabbitQueues() {
        try {
            HttpHeaders headers = new HttpHeaders();
            String auth = rabbitUser + ":" + rabbitPass;
            String encodedAuth = Base64.getEncoder().encodeToString(auth.getBytes(StandardCharsets.UTF_8));
            headers.set("Authorization", "Basic " + encodedAuth);

            ResponseEntity<String> res = restTemplate.exchange(
                    rabbitMgmtUrl + "/queues",
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    String.class
            );
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(res.getBody());
        } catch (Exception e) {
            return ResponseEntity.status(500).body(Map.of("error", e.getMessage()));
        }
    }
}