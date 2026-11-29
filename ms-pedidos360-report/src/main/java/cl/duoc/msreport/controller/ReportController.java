package cl.duoc.msreport.controller;

import cl.duoc.msreport.model.OrderMetric;
import cl.duoc.msreport.model.ProductSalesMetric;
import cl.duoc.msreport.repository.OrderMetricRepository;
import cl.duoc.msreport.repository.ProductSalesMetricRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/report")
public class ReportController {

    @Autowired
    private OrderMetricRepository orderMetricRepository;

    @Autowired
    private ProductSalesMetricRepository productSalesMetricRepository;

    @GetMapping("/kpis")
    public Map<String, Object> getKpis(@RequestParam(defaultValue = "all") String range) {
        List<OrderMetric> orders;
        if ("last24h".equalsIgnoreCase(range)) {
            orders = orderMetricRepository.findByCreatedAtAfter(LocalDateTime.now().minusHours(24));
        } else if ("last7d".equalsIgnoreCase(range)) {
            orders = orderMetricRepository.findByCreatedAtAfter(LocalDateTime.now().minusDays(7));
        } else {
            orders = orderMetricRepository.findAll();
        }

        double totalSales = orders.stream()
                .filter(o -> !"CANCELADO".equalsIgnoreCase(o.getCurrentStatus()))
                .mapToDouble(o -> o.getTotalAmount() != null ? o.getTotalAmount() : 0.0)
                .sum();

        long activeOrders = orders.stream()
                .filter(o -> List.of("CREADO", "ACEPTADO", "EN_PREPARACION", "DESPACHADO")
                        .contains(o.getCurrentStatus() != null ? o.getCurrentStatus().toUpperCase() : ""))
                .count();

        long deliveredOrders = orders.stream()
                .filter(o -> "ENTREGADO".equalsIgnoreCase(o.getCurrentStatus()))
                .count();

        long cancelledOrders = orders.stream()
                .filter(o -> "CANCELADO".equalsIgnoreCase(o.getCurrentStatus()))
                .count();

        double avgLeadTimeMinutes = orders.stream()
                .filter(o -> o.getLeadTimeMinutes() != null && o.getLeadTimeMinutes() > 0)
                .mapToDouble(OrderMetric::getLeadTimeMinutes)
                .average()
                .orElse(0.0);

        Map<String, Long> statusBreakdown = orders.stream()
                .collect(Collectors.groupingBy(
                        o -> o.getCurrentStatus() != null ? o.getCurrentStatus() : "DESCONOCIDO",
                        Collectors.counting()
                ));

        DateTimeFormatter hourFmt = DateTimeFormatter.ofPattern("dd/MM HH:00");
        Map<String, Double> salesByHourMap = new TreeMap<>();
        for (OrderMetric o : orders) {
            if (!"CANCELADO".equalsIgnoreCase(o.getCurrentStatus()) && o.getCreatedAt() != null) {
                String hourKey = o.getCreatedAt().format(hourFmt);
                salesByHourMap.merge(hourKey, o.getTotalAmount() != null ? o.getTotalAmount() : 0.0, Double::sum);
            }
        }

        List> salesByHour = salesByHourMap.entrySet().stream()
                .map(e -> Map.<String, Object>of("hour", e.getKey(), "total", e.getValue()))
                .collect(Collectors.toList());

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("range", range);
        response.put("totalOrders", orders.size());
        response.put("totalSales", totalSales);
        response.put("activeOrders", activeOrders);
        response.put("deliveredOrders", deliveredOrders);
        response.put("cancelledOrders", cancelledOrders);
        response.put("averageLeadTimeMinutes", Math.round(avgLeadTimeMinutes * 100.0) / 100.0);
        response.put("statusBreakdown", statusBreakdown);
        response.put("salesByHour", salesByHour);
        return response;
    }

    @GetMapping("/top-products")
    public List<ProductSalesMetric> getTopProducts() {
        return productSalesMetricRepository.findAllByOrderByTotalUnitsSoldDesc();
    }
}