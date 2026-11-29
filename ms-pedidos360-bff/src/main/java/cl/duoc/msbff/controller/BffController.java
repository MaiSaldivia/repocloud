package cl.duoc.msbff.controller;

import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestTemplate;

import cl.duoc.msbff.dto.DashboardDTO;
import cl.duoc.msbff.dto.OrderDTO;
import cl.duoc.msbff.dto.ProductDTO;
import cl.duoc.msbff.service.DataService;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class BffController {

    @Autowired
    private DataService dataService;

    @Value("${services.orders.url}")
    private String ordersUrl;

    private final RestTemplate restTemplate = new RestTemplate();

    @GetMapping("/dashboard")
    public ResponseEntity<DashboardDTO> getDashboard() {
        return ResponseEntity.ok(dataService.obtenerDashboard());
    }

    @GetMapping("/catalog/products")
    public ResponseEntity<List<ProductDTO>> getProducts() {
        return ResponseEntity.ok(dataService.obtenerProductos());
    }

    @PostMapping("/catalog/products")
    public ResponseEntity<ProductDTO> createProduct(@RequestBody ProductDTO product) {
        return ResponseEntity.ok(dataService.crearProducto(product));
    }

    @PutMapping("/catalog/products/{id}")
    public ResponseEntity<ProductDTO> updateProduct(@PathVariable Long id, @RequestBody ProductDTO product) {
        return ResponseEntity.ok(dataService.actualizarProducto(id, product));
    }

    @DeleteMapping("/catalog/products/{id}")
    public ResponseEntity<Void> deleteProduct(@PathVariable Long id) {
        dataService.eliminarProducto(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/orders")
    public ResponseEntity<List<OrderDTO>> getOrders() {
        return ResponseEntity.ok(dataService.obtenerPedidos());
    }

    @PostMapping("/orders")
    public ResponseEntity<OrderDTO> createOrder(@RequestBody OrderDTO order) {
        return ResponseEntity.ok(dataService.crearPedido(order));
    }

    @PutMapping("/orders/{id}/status")
    public ResponseEntity<OrderDTO> updateOrderStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> body,
            @RequestHeader(value = "X-User-Email", required = false) String userEmail) {
        if (userEmail != null && !userEmail.isBlank()) {
            HttpHeaders headers = new HttpHeaders();
            headers.set("X-User-Email", userEmail);
            HttpEntity> entity = new HttpEntity<>(body, headers);
            ResponseEntity<OrderDTO> resp = restTemplate.exchange(
                    ordersUrl + "/api/orders/" + id + "/status",
                    HttpMethod.PUT,
                    entity,
                    OrderDTO.class
            );
            return ResponseEntity.ok(resp.getBody());
        }
        return ResponseEntity.ok(dataService.actualizarEstadoPedido(id, body.get("status")));
    }

    @PostMapping("/orders/{id}/invoice")
    public ResponseEntity<OrderDTO> invoiceOrder(
            @PathVariable Long id,
            @RequestHeader(value = "X-User-Email", required = false) String userEmail) {
        if (userEmail != null && !userEmail.isBlank()) {
            HttpHeaders headers = new HttpHeaders();
            headers.set("X-User-Email", userEmail);
            HttpEntity<Void> entity = new HttpEntity<>(headers);
            ResponseEntity<OrderDTO> resp = restTemplate.exchange(
                    ordersUrl + "/api/orders/" + id + "/invoice",
                    HttpMethod.POST,
                    entity,
                    OrderDTO.class
            );
            return ResponseEntity.ok(resp.getBody());
        }
        return ResponseEntity.ok(dataService.facturarPedido(id));
    }
}