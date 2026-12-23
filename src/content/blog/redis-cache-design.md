---
title: 'Redis 缓存设计：穿透、击穿、雪崩与一致性'
description: '梳理缓存读写的基本模式，分析穿透、击穿、雪崩三类典型问题的成因与对策，并讨论缓存与数据库的一致性方案。'
pubDate: 2026-07-19
category: '数据库'
tags:
  - Redis
  - 缓存
  - 高可用
draft: false
featured: false
---

缓存是提升读取性能最直接的手段，但它也引入了一类新的问题：数据存在两份，如何保证它们正确、一致且在故障时不被拖垮。

## 基本模式：Cache-Aside

Cache-Aside（旁路缓存）是最常用的读写模式：

**读请求**

1. 先查询缓存，命中则直接返回。
2. 未命中时查询数据库。
3. 把数据库结果写入缓存并设置过期时间。
4. 返回结果。

**写请求**

1. 先更新数据库。
2. 再删除缓存（而不是更新缓存）。

```java
public Order getOrder(Long id) {
    String key = "order:" + id;
    Order cached = (Order) redisTemplate.opsForValue().get(key);
    if (cached != null) {
        return cached;
    }
    Order order = orderMapper.selectById(id);
    if (order != null) {
        redisTemplate.opsForValue().set(key, order, 10, TimeUnit.MINUTES);
    }
    return order;
}
```

之所以“删除”而不是“更新”缓存，是因为并发写时两个线程更新缓存的顺序可能与更新数据库的顺序相反，导致缓存中残留旧值。删除操作是幂等的，不存在这个问题。

## 三类典型问题

| 问题 | 触发条件 | 后果 |
| --- | --- | --- |
| 缓存穿透 | 查询的数据在缓存和数据库中都不存在 | 所有请求落到数据库 |
| 缓存击穿 | 某个热点 key 过期的瞬间，大量并发请求到达 | 数据库瞬时压力激增 |
| 缓存雪崩 | 大量 key 同时过期，或 Redis 整体不可用 | 数据库被压垮 |

### 缓存穿透

恶意请求或程序缺陷可能持续查询不存在的数据。两种常用对策：

1. **缓存空值**：数据库查不到时，写入一个短过期时间的空值。

   ```java
   if (order == null) {
       redisTemplate.opsForValue().set(key, "NULL", 60, TimeUnit.SECONDS);
   }
   ```

2. **布隆过滤器**：在访问缓存之前先判断数据是否可能存在，不存在的数据直接拦截。布隆过滤器存在误判率，但不会漏判。

### 缓存击穿

热点 key 过期的瞬间，大量请求同时未命中并涌向数据库。解决方式是让同一个 key 只有一个线程去重建缓存：

```java
public Order getOrderWithRebuild(Long id) {
    String key = "order:" + id;
    String lockKey = "lock:order:" + id;

    Order cached = getFromCache(key);
    if (cached != null) {
        return cached;
    }
    // 未抢到锁的线程短暂等待后重试读取缓存
    if (redisTemplate.opsForValue().setIfAbsent(lockKey, "1", Duration.ofSeconds(3))) {
        try {
            Order order = orderMapper.selectById(id);
            writeToCache(key, order);
            return order;
        } finally {
            redisTemplate.delete(lockKey);
        }
    }
    Thread.sleep(50);
    return getFromCache(key);
}
```

另一种方式是**逻辑过期**：缓存值不设置物理过期时间，而是在值中保存一个逻辑过期时间，由发现过期的那个线程异步重建数据，其余线程继续返回旧值。

### 缓存雪崩

- 为过期时间添加随机抖动，避免大量 key 同时失效：`基础时间 + 随机偏移`。
- 保证 Redis 本身的高可用，使用哨兵或集群模式。
- 在应用层对数据库请求做限流和降级，保证极端情况下数据库不会被压垮。

## 缓存与数据库的一致性

先更新数据库再删除缓存，在绝大多数场景下已经足够。两种常见的增强方案：

1. **延迟双删**：更新数据库后删除缓存，等待一小段时间（覆盖读请求把旧值写回缓存的窗口）后再删除一次。
2. **基于 binlog 的异步更新**：使用 Canal 等工具订阅 binlog，数据变更后自动更新或删除缓存，业务代码无需感知。

需要强一致的业务不应使用缓存，或者应在读取时加分布式锁。缓存适合容忍短暂不一致的读取场景。

## 实践清单

- 所有缓存 key 都设置过期时间，并加入随机抖动。
- 对不存在的数据缓存空值，或在入口处使用布隆过滤器。
- 热点数据采用互斥重建或逻辑过期。
- 监控缓存命中率，命中率持续下降通常意味着过期策略或 key 设计有问题。
