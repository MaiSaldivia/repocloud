package cl.duoc.msorders.service;

import cl.duoc.msorders.dto.NotificationMessage;
import cl.duoc.msorders.model.Order;
import cl.duoc.msorders.repository.OrderRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class OrderService {

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private NotificationPublisher notificationPublisher;

    public List<Order> getOrdersWithFilters(String status, LocalDateTime from, LocalDateTime to) {
        if (status != null && from != null && to != null) {
            return orderRepository.findByStatusAndCreatedAtBetween(status, from, to);
        } else if (status != null) {
            return orderRepository.findByStatus(status);
        } else if (from != null && to != null) {
            return orderRepository.findByCreatedAtBetween(from, to);
        }
        return orderRepository.findAll();
    }

    public Optional<Order> getOrderById(Long id) {
        return orderRepository.findById(id);
    }

    public Order createOrder(Order order) {
        if (order.getItems() != null && !order.getItems().isEmpty()) {
            order.getItems().forEach(i -> i.setOrder(order));
            String resumen = order.getItems().stream()
                    .map(i -> i.getProductName() + " (x" + i.getQuantity() + ")")
                    .collect(Collectors.joining(", "));
            order.setItemDescription(resumen);
            int totalQty = order.getItems().stream().mapToInt(i -> i.getQuantity()).sum();
            order.setQuantity(totalQty);
        }

        Order savedOrder = orderRepository.save(order);

        try {
            NotificationMessage notif = new NotificationMessage(
                    savedOrder.getId(),
                    savedOrder.getCustomerEmail() != null ? savedOrder.getCustomerEmail() : "cliente@pedidos360.cl",
                    "Nuevo Pedido Creado #" + savedOrder.getId(),
                    "Tu pedido de (" + savedOrder.getItemDescription() + ") fue registrado con estado CREADO."
            );
            notificationPublisher.enviarNotificacion(notif);
        } catch (Exception e) {
            System.err.println("Error publicando notificacion de nuevo pedido: " + e.getMessage());
        }

        return savedOrder;
    }

    public Optional<Order> updateOrderStatus(Long id, String newStatus) {
        return orderRepository.findById(id).map(order -> {
            String currentStatus = order.getStatus();
            String cleanStatus = newStatus != null
                    ? newStatus.toUpperCase().replace("Ó", "O").replace("É", "E").replace("Á", "A").replace("Í", "I").replace("Ú", "U")
                    : "";

            if ("DESPACHADO".equalsIgnoreCase(cleanStatus)
                    && !"ACEPTADO".equalsIgnoreCase(currentStatus)
                    && !"EN_PREPARACION".equalsIgnoreCase(currentStatus)) {
                throw new IllegalArgumentException("No se puede despachar un pedido que no ha sido ACEPTADO o puesto EN_PREPARACION previamente.");
            }

            order.setStatus(cleanStatus);
            Order updatedOrder = orderRepository.save(order);

            try {
                String email = updatedOrder.getCustomerEmail() != null ? updatedOrder.getCustomerEmail() : "cliente@pedidos360.cl";
                NotificationMessage notif = new NotificationMessage(
                        updatedOrder.getId(),
                        email,
                        "Actualización de Pedido #" + updatedOrder.getId(),
                        "El estado de tu pedido ha cambiado a: " + updatedOrder.getStatus()
                );
                notificationPublisher.enviarNotificacion(notif);

                // Si el pedido fue ACEPTADO, enviar comanda a la cola de cocina (q.cmd.kitchen)
                if ("ACEPTADO".equalsIgnoreCase(cleanStatus)) {
                    NotificationMessage kitchenMsg = new NotificationMessage(
                            updatedOrder.getId(),
                            email,
                            "Comanda Cocina Pedido #" + updatedOrder.getId(),
                            "Preparar ítems: " + updatedOrder.getItemDescription()
                    );
                    notificationPublisher.enviarACocina(kitchenMsg);
                }
            } catch (Exception e) {
                System.err.println("Error publicando eventos RabbitMQ: " + e.getMessage());
            }

            return updatedOrder;
        });
    }

    public Optional<Order> invoiceOrder(Long id) {
        return orderRepository.findById(id).map(order -> {
            if ("CANCELADO".equalsIgnoreCase(order.getStatus())) {
                throw new IllegalArgumentException("No se puede facturar un pedido CANCELADO.");
            }
            if (Boolean.TRUE.equals(order.getInvoiced())) {
                return order;
            }
            String invoiceNum = "FAC-" + LocalDateTime.now().getYear() + "-" + String.format("%05d", order.getId());
            order.setInvoiced(true);
            order.setInvoiceNumber(invoiceNum);
            order.setInvoicedAt(LocalDateTime.now());
            Order saved = orderRepository.save(order);

            try {
                String email = saved.getCustomerEmail() != null ? saved.getCustomerEmail() : "cliente@pedidos360.cl";
                NotificationMessage invoiceMsg = new NotificationMessage(
                        saved.getId(),
                        email,
                        "Factura Electrónica " + invoiceNum + " - Pedido #" + saved.getId(),
                        "Documento emitido por $" + saved.getTotalAmount() + " | Detalle: " + saved.getItemDescription()
                );
                notificationPublisher.enviarAFacturacion(invoiceMsg);
                notificationPublisher.enviarNotificacion(invoiceMsg);
            } catch (Exception e) {
                System.err.println("Error publicando evento de facturación: " + e.getMessage());
            }

            return saved;
        });
    }
}