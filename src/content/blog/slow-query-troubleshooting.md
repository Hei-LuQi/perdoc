---
title: '项目实战：一次线上接口慢查询的排查复盘'
description: '从一个接口响应时间从 200ms 涨到 4s 的线上问题出发，复盘从监控定位到 SQL 分析、索引优化与验证的完整排查过程。'
pubDate: 2026-12-05
category: '项目实战'
tags:
  - MySQL
  - 性能优化
  - 问题排查
draft: false
featured: false
---

这是一次典型的慢查询排查过程。记录下来的目的不是展示某个技巧，而是留下一个可以复用的排查顺序。

## 问题现象

订单列表接口的 P99 响应时间从约 200ms 上升到 4s 左右，数据库 CPU 使用率从 30% 升到 85%。发布记录显示最近两天没有代码变更，但订单表的数据量刚突破 500 万行。

## 第一步：缩小范围

先看监控，避免在没有方向的情况下翻代码：

1. **接口耗时分布**：只有订单列表接口变慢，其他接口正常，问题范围缩小到这个接口依赖的查询。
2. **调用链**：链路追踪显示 95% 的时间花在一条 SQL 上。
3. **慢查询日志**：在 MySQL 慢日志中找到了这条语句，查询耗时约 3.8s，扫描行数约 480 万。

```sql
SELECT * FROM `order`
WHERE user_id = 1001
  AND DATE(created_at) >= '2026-12-01'
ORDER BY created_at DESC
LIMIT 20;
```

扫描行数接近全表，说明索引没有被正确使用。

## 第二步：用 EXPLAIN 定位原因

```sql
EXPLAIN SELECT * FROM `order`
WHERE user_id = 1001 AND DATE(created_at) >= '2026-12-01'
ORDER BY created_at DESC LIMIT 20;
```

关键输出如下：

```text
id | select_type | table  | type | key              | rows    | Extra
1  | SIMPLE      | order  | ref  | idx_user_created | 4821300 | Using where; Using filesort
```

`rows` 接近全表行数，并且出现了 `Using filesort`。表中已有索引 `idx_user_created (user_id, created_at)`，但查询没有按预期使用它。

原因有两点：

1. **对索引列使用了函数**：`DATE(created_at)` 让优化器无法使用 `created_at` 进行范围查找。
2. **统计信息不准确**：`user_id = 1001` 是一个测试账号，名下订单数量极少；而优化器估算的行数明显偏大，说明索引统计信息已经失真。

## 第三步：修复

**改写 SQL**，让索引列保持原样：

```sql
SELECT * FROM `order`
WHERE user_id = 1001
  AND created_at >= '2026-12-01'
ORDER BY created_at DESC
LIMIT 20;
```

**更新统计信息**：

```sql
ANALYZE TABLE `order`;
```

**补充覆盖索引**，减少回表。列表页只用到少量字段，可以把这些字段加入索引：

```sql
ALTER TABLE `order` ADD INDEX idx_user_created_cover (user_id, created_at, order_no, amount, status);
```

## 第四步：验证

修复后再次执行 EXPLAIN：

```text
type: ref | key: idx_user_created_cover | rows: 18 | Extra: Using where; Using index
```

- 扫描行数从 480 万降到 18。
- `Using filesort` 消失，排序直接利用索引的顺序完成。
- `Using index` 表明使用了覆盖索引，不需要回表。

上线后接口 P99 恢复到 180ms 左右，数据库 CPU 回落到 35%。

## 复盘：可以复用的排查顺序

1. **先看监控**：确定问题的影响范围，是全部接口还是单个接口。
2. **看调用链**：找到耗时集中的环节。
3. **看慢日志**：拿到具体的 SQL 与扫描行数。
4. **EXPLAIN**：确认访问类型、使用的索引与附加信息。
5. **修复并验证**：改写 SQL、调整索引或更新统计信息，再用 EXPLAIN 与监控数据确认效果。

## 遗留的改进项

- 建立索引使用的监控，及时发现未使用的索引与全表扫描。
- 在代码评审中把“索引列上使用函数”列为检查项，必要时引入 SQL 审核工具自动检查。
- 为核心接口补充慢查询告警，缩短发现问题的平均时间。
