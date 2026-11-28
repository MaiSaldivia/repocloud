package cl.duoc.msbff.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record OrderDTO(
    Long id,
    String customerEmail,
    Long productId,
    String itemDescription,
    Integer quantity,
    List<OrderItemDTO> items,
    BigDecimal totalAmount,
    String status,
    Boolean invoiced,
    String invoiceNumber,
    LocalDateTime invoicedAt,
    LocalDateTime createdAt
) {}