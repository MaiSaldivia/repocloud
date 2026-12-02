package cl.duoc.msbff.service;

import cl.duoc.msbff.dto.DashboardDTO;
import cl.duoc.msbff.dto.OrderDTO;
import cl.duoc.msbff.dto.OrderItemDTO;
import cl.duoc.msbff.dto.ProductDTO;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

@Service
public class DataService {

    private final RestClient restClientCatalog;
    private final RestClient restClientOrders;

    public DataService(
            @Value("${services.catalog.url:http://172.31.20.23:8081}") String catalogUrl,
            @Value("${services.orders.url:http://172.31.20.23:8082}") String ordersUrl) {

        this.restClientCatalog = RestClient.builder()
                .baseUrl(catalogUrl)
                .build();

        this.restClientOrders = RestClient.builder()
                .baseUrl(ordersUrl)
                .build();
    }

    // --- MÉTODOS DE CATÁLOGO ---
    public List<ProductDTO> obtenerProductos() {
        return restClientCatalog.get()
                .uri("/api/catalog/products")
                .retrieve()
                .body(new ParameterizedTypeReference<List<ProductDTO>>() {});
    }

    public ProductDTO obtenerProductoPorId(Long id) {
        return restClientCatalog.get()
                .uri("/api/catalog/products/" + id)
                .retrieve()
                .body(ProductDTO.class);
    }

    public ProductDTO crearProducto(ProductDTO producto) {
        return restClientCatalog.post()
                .uri("/api/catalog/products")
                .body(producto)
                .retrieve()
                .body(ProductDTO.class);
    }

    public ProductDTO actualizarProducto(Long id, ProductDTO producto) {
        return restClientCatalog.put()
                .uri("/api/catalog/products/" + id)
                .body(producto)
                .retrieve()
                .body(ProductDTO.class);
    }

    public void eliminarProducto(Long id) {
        restClientCatalog.delete()
                .uri("/api/catalog/products/" + id)
                .retrieve()
                .toBodilessEntity();
    }

    private void ajustarStockProducto(Long productId, int delta) {
        restClientCatalog.put()
                .uri("/api/catalog/products/" + productId + "/stock")
                .body(Map.of("delta", delta))
                .retrieve()
                .toBodilessEntity();
    }

    // --- MÉTODOS DE PEDIDOS ---
    public List<OrderDTO> obtenerPedidos() {
        return restClientOrders.get()
                .uri("/api/orders")
                .retrieve()
                .body(new ParameterizedTypeReference<List<OrderDTO>>() {});
    }

    public OrderDTO obtenerPedidoPorId(Long id) {
        return restClientOrders.get()
                .uri("/api/orders/" + id)
                .retrieve()
                .body(OrderDTO.class);
    }

    public OrderDTO crearPedido(OrderDTO pedido) {
        return restClientOrders.post()
                .uri("/api/orders")
                .body(pedido)
                .retrieve()
                .body(OrderDTO.class);
    }

    public OrderDTO facturarPedido(Long id) {
        return facturarPedido(id, null);
    }

    public OrderDTO facturarPedido(Long id, String userEmail) {
        var reqSpec = restClientOrders.post()
                .uri("/api/orders/" + id + "/invoice");
        if (userEmail != null && !userEmail.isBlank()) {
            reqSpec = reqSpec.header("X-User-Email", userEmail);
        }
        return reqSpec
                .retrieve()
                .body(OrderDTO.class);
    }

    // --- DASHBOARD UNIFICADO (BFF) ---
    public DashboardDTO obtenerDashboard() {
        List<ProductDTO> productos = obtenerProductos();
        List<OrderDTO> pedidos = obtenerPedidos();
        return new DashboardDTO(productos, pedidos);
    }

    // --- ACTUALIZACIÓN DE ESTADO DE PEDIDO, DESCUENTO Y DEVOLUCIÓN DE STOCK ---
    public OrderDTO actualizarEstadoPedido(Long id, String status) {
        return actualizarEstadoPedido(id, status, null);
    }

    public OrderDTO actualizarEstadoPedido(Long id, String status, String userEmail) {
        OrderDTO existingOrder = obtenerPedidoPorId(id);
        String estadoAnterior = existingOrder != null && existingOrder.status() != null
                ? existingOrder.status().toUpperCase()
                : "";
        String nuevoEstado = status != null
                ? status.toUpperCase().replace("Ó", "O").replace("É", "E").replace("Á", "A").replace("Í", "I").replace("Ú", "U")
                : "";

        // 1. Validar stock disponible de todos los ítems antes de ACEPTAR
        if ("ACEPTADO".equals(nuevoEstado) && !"ACEPTADO".equals(estadoAnterior) && existingOrder != null) {
            if (existingOrder.items() != null && !existingOrder.items().isEmpty()) {
                for (OrderItemDTO item : existingOrder.items()) {
                    ProductDTO prod = obtenerProductoPorId(item.productId());
                    if (prod == null || prod.stock() == null || prod.stock() < item.quantity()) {
                        throw new IllegalArgumentException("Stock insuficiente para el producto: " + item.productName());
                    }
                }
            } else if (existingOrder.productId() != null) {
                ProductDTO prod = obtenerProductoPorId(existingOrder.productId());
                int req = existingOrder.quantity() != null ? existingOrder.quantity() : 1;
                if (prod == null || prod.stock() == null || prod.stock() < req) {
                    throw new IllegalArgumentException("Stock insuficiente para aceptar la orden.");
                }
            }
        }

        // 2. Actualizar estado en ms-orders (esto dispara notificaciones y comanda de cocina en RabbitMQ)
        var reqSpec = restClientOrders.put()
                .uri("/api/orders/" + id + "/status");
        if (userEmail != null && !userEmail.isBlank()) {
            reqSpec = reqSpec.header("X-User-Email", userEmail);
        }
        OrderDTO updatedOrder = reqSpec
                .body(Map.of("status", status))
                .retrieve()
                .body(OrderDTO.class);

        // 3. Descontar stock al pasar a ACEPTADO
        if ("ACEPTADO".equals(nuevoEstado) && !"ACEPTADO".equals(estadoAnterior) && updatedOrder != null) {
            try {
                if (updatedOrder.items() != null && !updatedOrder.items().isEmpty()) {
                    for (OrderItemDTO item : updatedOrder.items()) {
                        ajustarStockProducto(item.productId(), -item.quantity());
                    }
                } else if (updatedOrder.productId() != null) {
                    int req = updatedOrder.quantity() != null ? updatedOrder.quantity() : 1;
                    ajustarStockProducto(updatedOrder.productId(), -req);
                }
            } catch (Exception e) {
                System.err.println("Error al descontar stock del pedido #" + id + ": " + e.getMessage());
            }
        }

        // 4. Devolver stock al catálogo si pasa a CANCELADO desde un estado donde ya se descontó stock
        boolean yaDescontoStock = List.of("ACEPTADO", "EN_PREPARACION", "EN_PREPARACIÓN", "DESPACHADO")
                .contains(estadoAnterior);

        if ("CANCELADO".equals(nuevoEstado) && yaDescontoStock && updatedOrder != null) {
            try {
                if (updatedOrder.items() != null && !updatedOrder.items().isEmpty()) {
                    for (OrderItemDTO item : updatedOrder.items()) {
                        ajustarStockProducto(item.productId(), item.quantity());
                    }
                } else if (updatedOrder.productId() != null) {
                    int req = updatedOrder.quantity() != null ? updatedOrder.quantity() : 1;
                    ajustarStockProducto(updatedOrder.productId(), req);
                }
            } catch (Exception e) {
                System.err.println("Error al devolver stock del pedido cancelado #" + id + ": " + e.getMessage());
            }
        }

        return updatedOrder;
    }
}