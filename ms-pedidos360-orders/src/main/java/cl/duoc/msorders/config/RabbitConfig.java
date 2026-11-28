package cl.duoc.msorders.config;

import org.springframework.amqp.core.*;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.HashMap;
import java.util.Map;

@Configuration
public class RabbitConfig {

    @Value("${rabbitmq.exchanges.direct:cmd.direct}")
    private String directExchangeName;

    @Value("${rabbitmq.exchanges.dlx:cmd.dead.dlx}")
    private String dlxExchangeName;

    @Bean
    public Jackson2JsonMessageConverter jsonMessageConverter() {
        return new Jackson2JsonMessageConverter();
    }

    @Bean
    public RabbitAdmin rabbitAdmin(ConnectionFactory connectionFactory) {
        RabbitAdmin admin = new RabbitAdmin(connectionFactory);
        admin.setAutoStartup(true);
        return admin;
    }

    @Bean
    public DirectExchange directExchange() {
        return new DirectExchange(directExchangeName);
    }

    @Bean
    public DirectExchange deadLetterExchange() {
        return new DirectExchange(dlxExchangeName);
    }

    private Queue buildMainQueue(String queueName, String routingKey) {
        Map<String, Object> args = new HashMap<>();
        args.put("x-dead-letter-exchange", dlxExchangeName);
        args.put("x-dead-letter-routing-key", routingKey);
        return QueueBuilder.durable(queueName).withArguments(args).build();
    }

    // --- EMAIL ---
    @Bean public Queue emailDlq() { return QueueBuilder.durable("q.cmd.email.dlq").build(); }
    @Bean public Queue emailQueue() { return buildMainQueue("q.cmd.email", "email.send"); }
    @Bean public Binding emailBinding() { return BindingBuilder.bind(emailQueue()).to(directExchange()).with("email.send"); }
    @Bean public Binding emailDlqBinding() { return BindingBuilder.bind(emailDlq()).to(deadLetterExchange()).with("email.send"); }

    // --- KITCHEN ---
    @Bean public Queue kitchenDlq() { return QueueBuilder.durable("q.cmd.kitchen.dlq").build(); }
    @Bean public Queue kitchenQueue() { return buildMainQueue("q.cmd.kitchen", "kitchen.send"); }
    @Bean public Binding kitchenBinding() { return BindingBuilder.bind(kitchenQueue()).to(directExchange()).with("kitchen.send"); }
    @Bean public Binding kitchenDlqBinding() { return BindingBuilder.bind(kitchenDlq()).to(deadLetterExchange()).with("kitchen.send"); }

    // --- INVOICE ---
    @Bean public Queue invoiceDlq() { return QueueBuilder.durable("q.cmd.invoice.dlq").build(); }
    @Bean public Queue invoiceQueue() { return buildMainQueue("q.cmd.invoice", "invoice.send"); }
    @Bean public Binding invoiceBinding() { return BindingBuilder.bind(invoiceQueue()).to(directExchange()).with("invoice.send"); }
    @Bean public Binding invoiceDlqBinding() { return BindingBuilder.bind(invoiceDlq()).to(deadLetterExchange()).with("invoice.send"); }
}