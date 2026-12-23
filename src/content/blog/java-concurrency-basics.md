---
title: 'Java 并发编程基础：原子性、可见性与有序性'
description: '从 Java 内存模型出发，理解并发问题的三个根源，并掌握 volatile、锁、原子类与线程池的正确使用方式。'
pubDate: 2026-03-14
updatedDate: 2026-09-02
category: 'Java'
tags:
  - Java
  - 并发编程
  - JUC
draft: false
featured: true
---

并发问题看似五花八门，归根结底只有三类：**原子性、可见性、有序性**。理解这三个概念，比记住任何 API 都重要。

## 并发问题的三个根源

| 性质 | 含义 | 典型问题 | 解决手段 |
| --- | --- | --- | --- |
| 原子性 | 一个操作不可被中断 | `count++` 丢失更新 | 锁、原子类 |
| 可见性 | 一个线程的修改对其他线程立即可见 | 线程一直读到旧值 | `volatile`、锁 |
| 有序性 | 禁止指令重排导致语义改变 | 双重检查锁定失效 | `volatile`、`final` |

> Java 内存模型（JMM）通过 **happens-before** 规则定义了写入何时对其他线程可见。只要两个操作之间满足 happens-before 关系，前者对共享变量的修改对后者可见。

常见的 happens-before 规则包括：程序顺序规则、监视器锁规则（解锁先于后续加锁）、`volatile` 变量规则，以及线程的 `start()` 与 `join()`。

## volatile：只保证可见性和有序性

```java
public class TaskRunner {
    private volatile boolean running = true;

    public void stop() {
        running = false; // 对其他线程立即可见
    }

    public void loop() {
        while (running) {
            doWork();
        }
    }
}
```

`volatile` 适用于**一写多读**的状态标志。它不能保证原子性，下面的写法仍然是错误的：

```java
private volatile int count = 0;

public void increment() {
    count++; // 读取、加一、写回是三步，仍会丢失更新
}
```

## 原子类：无锁的原子操作

```java
private final AtomicInteger count = new AtomicInteger();

public void increment() {
    count.incrementAndGet();
}

public boolean tryReserve() {
    // 以 CAS 方式把 0 改成 1，失败说明已被占用
    return count.compareAndSet(0, 1);
}
```

原子类基于 CPU 的 **compare-and-swap** 指令实现，在竞争不激烈时性能优于锁。但要注意 `incrementAndGet` 这类复合方法才是原子的，多个原子方法组合起来并不原子。

## 锁：synchronized 与 ReentrantLock

| 对比项 | `synchronized` | `ReentrantLock` |
| --- | --- | --- |
| 获取方式 | 自动获取与释放 | 必须在 `finally` 中 `unlock()` |
| 可中断 | 否 | 支持 `lockInterruptibly()` |
| 超时获取 | 否 | 支持 `tryLock(time, unit)` |
| 公平锁 | 否 | 可选 |
| 条件变量 | 一个 | 多个 `Condition` |

选择原则：优先使用 `synchronized`，只有在需要可中断、超时或公平锁时才使用 `ReentrantLock`。

```java
private final ReentrantLock lock = new ReentrantLock();

public void transfer(Account from, Account to, long amount) {
    lock.lock();
    try {
        from.debit(amount);
        to.credit(amount);
    } finally {
        lock.unlock(); // 必须释放，否则其他线程永久阻塞
    }
}
```

## 线程池：不要使用 Executors 的快捷方法

`Executors.newCachedThreadPool()` 的最大线程数是 `Integer.MAX_VALUE`，在高并发下会创建大量线程并耗尽内存。生产环境应手动构造线程池：

```java
ThreadPoolExecutor executor = new ThreadPoolExecutor(
    4,                                  // 核心线程数
    8,                                  // 最大线程数
    60, TimeUnit.SECONDS,               // 空闲线程存活时间
    new ArrayBlockingQueue<>(200),      // 有界队列，防止无限堆积
    // 命名线程，便于排查问题（ThreadFactoryBuilder 来自 Guava）
    new ThreadFactoryBuilder()
        .setNameFormat("order-pool-%d")
        .build(),
    new ThreadPoolExecutor.CallerRunsPolicy() // 拒绝策略：由调用线程执行，起到背压作用
);
```

线程数的经验值：

- **CPU 密集型**任务：线程数约等于 CPU 核心数。
- **IO 密集型**任务：线程数可设为 `核心数 * (1 + 等待时间 / 计算时间)`。

更重要的是通过压测确定数值，并给队列设置上限。

## 小结

1. 先判断问题属于原子性、可见性还是有序性，再选择工具。
2. 状态标志用 `volatile`，计数用原子类，复合操作用锁。
3. 线程池必须有界、可命名、有明确的拒绝策略。
