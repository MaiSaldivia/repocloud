package cl.duoc.msnotify.consumer;

import cl.duoc.msnotify.dto.NotificationMessage;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class NotificationConsumer {

    private final ObjectMapper objectMapper;

    @RabbitListener(queues = "${rabbitmq.queues.email:q.cmd.email}")
    public void recibirMensajeEmail(byte[] contenido) {
        procesar("EMAIL", contenido);
    }

    @RabbitListener(queues = "q.cmd.kitchen")
    public void recibirMensajeCocina(byte[] contenido) {
        procesar("KITCHEN (COCINA)", contenido);
    }

    @RabbitListener(queues = "q.cmd.invoice")
    public void recibirMensajeFactura(byte[] contenido) {
        procesar("INVOICE (FACTURACIÓN)", contenido);
    }

    private void procesar(String canal, byte[] contenido) {
        try {
            NotificationMessage mensaje = objectMapper.readValue(contenido, NotificationMessage.class);
            log.info("==========================================");
            log.info("--- [{}] MENSAJE RECIBIDO ---", canal);
            log.info("Pedido ID    : {}", mensaje.getPedidoId());
            log.info("Destinatario : {}", mensaje.getEmail());
            log.info("Asunto       : {}", mensaje.getAsunto());
            log.info("Detalle      : {}", mensaje.getMensaje());
            log.info("==========================================");
        } catch (Exception e) {
            log.error("Error procesando en [{}]: {}. Redirigiendo a DLQ...", canal, e.getMessage());
            throw new RuntimeException("Error en lectura de mensaje", e);
        }
    }
}