---
name: '订单中心服务'
description: '支撑交易流程的订单服务，负责订单创建、状态流转、超时关闭与幂等控制。'
techStack:
  - Spring Boot 3
  - Spring Cloud
  - MySQL
  - Redis
  - RocketMQ
status: 已上线
featured: true
order: 2
startDate: 2025-11-10
---

## 项目背景

交易链路需要一个独立的订单服务，统一处理下单、支付回调、发货确认与超时取消，并向上游提供稳定的接口。

## 核心功能

- **订单创建**：基于请求号实现幂等，重复提交返回同一笔订单。
- **状态机**：使用枚举定义状态与允许的流转，非法流转直接拒绝。
- **超时关闭**：下单后 30 分钟未支付自动关闭，通过延迟消息实现。
- **库存回补**：订单关闭时发送消息通知库存服务释放占用。

## 技术要点

### 幂等控制

```java
public Order createOrder(CreateOrderCommand command) {
    // 唯一索引保证同一请求号只会成功插入一次
    if (orderMapper.existsByRequestNo(command.requestNo())) {
        return orderMapper.getByRequestNo(command.requestNo());
    }
    Order order = Order.create(command);
    orderMapper.insert(order);
    return order;
}
```

### 状态流转

```java
public enum OrderStatus {
    CREATED, PAID, SHIPPED, COMPLETED, CLOSED;

    private static final Map<OrderStatus, Set<OrderStatus>> TRANSITIONS = Map.of(
        CREATED,   Set.of(PAID, CLOSED),
        PAID,      Set.of(SHIPPED, CLOSED),
        SHIPPED,   Set.of(COMPLETED)
    );

    public boolean canTransitionTo(OrderStatus target) {
        return TRANSITIONS.getOrDefault(this, Set.of()).contains(target);
    }
}
```

## 经验总结

- 状态流转规则集中定义在一处，避免散落在各个业务方法中。
- 延迟消息的投递时间并不精确，消费端必须再次校验订单状态。
