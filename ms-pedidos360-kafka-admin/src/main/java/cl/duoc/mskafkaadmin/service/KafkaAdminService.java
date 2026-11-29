package cl.duoc.mskafkaadmin.service;

import org.apache.kafka.clients.admin.*;
import org.apache.kafka.common.Node;
import org.apache.kafka.common.config.ConfigResource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

@Service
public class KafkaAdminService {

    @Autowired
    private AdminClient adminClient;

    // 1. Obtener estado del clúster (Brokers activos, controlador, ID)
    public Map<String, Object> getClusterOverview() throws Exception {
        DescribeClusterResult cluster = adminClient.describeCluster();
        String clusterId = cluster.clusterId().get(5, TimeUnit.SECONDS);
        Node controller = cluster.controller().get(5, TimeUnit.SECONDS);
        Collection<Node> nodes = cluster.nodes().get(5, TimeUnit.SECONDS);

        List> brokerList = nodes.stream()
                .map(n -> Map.<String, Object>of(
                        "id", n.id(),
                        "host", n.host(),
                        "port", n.port(),
                        "isController", controller != null && n.id() == controller.id()
                ))
                .collect(Collectors.toList());

        return Map.of(
                "clusterId", clusterId != null ? clusterId : "pedidos360-cluster",
                "controllerId", controller != null ? controller.id() : -1,
                "brokersCount", brokerList.size(),
                "brokers", brokerList
        );
    }

    // 2. Listar tópicos con particiones, réplicas y configuraciones (retention.ms, cleanup.policy)
    public List> listTopics() throws Exception {
        Set<String> topicNames = adminClient.listTopics().names().get(5, TimeUnit.SECONDS)
                .stream()
                .filter(name -> !name.startsWith("__"))
                .collect(Collectors.toSet());

        if (topicNames.isEmpty()) {
            return Collections.emptyList();
        }

        Map<String, TopicDescription> descriptions = adminClient.describeTopics(topicNames)
                .allTopicNames().get(5, TimeUnit.SECONDS);

        List<ConfigResource> resources = topicNames.stream()
                .map(name -> new ConfigResource(ConfigResource.Type.TOPIC, name))
                .collect(Collectors.toList());
        Map<ConfigResource, Config> configs = adminClient.describeConfigs(resources)
                .all().get(5, TimeUnit.SECONDS);

        List> result = new ArrayList<>();
        for (String name : topicNames.stream().sorted().collect(Collectors.toList())) {
            TopicDescription desc = descriptions.get(name);
            int partitions = desc.partitions().size();
            int replicationFactor = desc.partitions().isEmpty() ? 0 : desc.partitions().get(0).replicas().size();

            Config cfg = configs.get(new ConfigResource(ConfigResource.Type.TOPIC, name));
            String cleanupPolicy = cfg != null && cfg.get("cleanup.policy") != null
                    ? cfg.get("cleanup.policy").value() : "delete";
            String retentionMs = cfg != null && cfg.get("retention.ms") != null
                    ? cfg.get("retention.ms").value() : "604800000";

            Map<String, Object> item = new LinkedHashMap<>();
            item.put("name", name);
            item.put("partitions", partitions);
            item.put("replicationFactor", replicationFactor);
            item.put("cleanupPolicy", cleanupPolicy);
            item.put("retentionMs", retentionMs);
            result.add(item);
        }
        return result;
    }

    // 3. Crear nuevo tópico con particiones, réplicas y políticas
    public Map<String, Object> createTopic(String name, int partitions, short replicationFactor,
                                           String cleanupPolicy, String retentionMs) throws Exception {
        NewTopic newTopic = new NewTopic(name, partitions, replicationFactor);
        Map<String, String> configs = new HashMap<>();
        if (cleanupPolicy != null && !cleanupPolicy.isBlank()) {
            configs.put("cleanup.policy", cleanupPolicy);
        }
        if (retentionMs != null && !retentionMs.isBlank()) {
            configs.put("retention.ms", retentionMs);
        }
        newTopic.configs(configs);

        adminClient.createTopics(Collections.singletonList(newTopic)).all().get(5, TimeUnit.SECONDS);
        return Map.of(
                "message", "Tópico creado exitosamente",
                "topic", name,
                "partitions", partitions,
                "replicationFactor", replicationFactor
        );
    }

    // 4. Modificar configuraciones de un tópico existente (retention.ms, cleanup.policy)
    public Map<String, Object> updateTopicConfig(String topicName, String cleanupPolicy, String retentionMs) throws Exception {
        ConfigResource resource = new ConfigResource(ConfigResource.Type.TOPIC, topicName);
        List<AlterConfigOp> ops = new ArrayList<>();

        if (cleanupPolicy != null && !cleanupPolicy.isBlank()) {
            ops.add(new AlterConfigOp(new ConfigEntry("cleanup.policy", cleanupPolicy), AlterConfigOp.OpType.SET));
        }
        if (retentionMs != null && !retentionMs.isBlank()) {
            ops.add(new AlterConfigOp(new ConfigEntry("retention.ms", retentionMs), AlterConfigOp.OpType.SET));
        }

        if (!ops.isEmpty()) {
            adminClient.incrementalAlterConfigs(Map.of(resource, ops)).all().get(5, TimeUnit.SECONDS);
        }
        return Map.of("message", "Configuración actualizada para el tópico " + topicName);
    }

    // 5. Eliminar tópico
    public Map<String, Object> deleteTopic(String topicName) throws Exception {
        adminClient.deleteTopics(Collections.singletonList(topicName)).all().get(5, TimeUnit.SECONDS);
        return Map.of("message", "Tópico eliminado: " + topicName);
    }

    // 6. Listar e inspeccionar Consumer Groups
    public List> listConsumerGroups() throws Exception {
        Collection<ConsumerGroupListing> listings = adminClient.listConsumerGroups().all().get(5, TimeUnit.SECONDS);
        List<String> groupIds = listings.stream().map(ConsumerGroupListing::groupId).collect(Collectors.toList());

        if (groupIds.isEmpty()) {
            return Collections.emptyList();
        }

        Map<String, ConsumerGroupDescription> descriptions = adminClient.describeConsumerGroups(groupIds)
                .all().get(5, TimeUnit.SECONDS);

        List> result = new ArrayList<>();
        for (String gid : groupIds) {
            ConsumerGroupDescription desc = descriptions.get(gid);
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("groupId", gid);
            item.put("state", desc.state().toString());
            item.put("membersCount", desc.members().size());
            item.put("coordinator", desc.coordinator() != null ? desc.coordinator().host() + ":" + desc.coordinator().port() : "N/A");
            result.add(item);
        }
        return result;
    }

    // 7. Eliminar Consumer Group
    public Map<String, Object> deleteConsumerGroup(String groupId) throws Exception {
        adminClient.deleteConsumerGroups(Collections.singletonList(groupId)).all().get(5, TimeUnit.SECONDS);
        return Map.of("message", "Consumer group eliminado: " + groupId);
    }
}