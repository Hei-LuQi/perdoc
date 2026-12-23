---
title: 'MySQL 索引原理与 SQL 优化'
description: '理解 B+ 树索引、聚簇索引与回表，掌握覆盖索引、最左前缀与 EXPLAIN 分析方法，并了解常见的索引失效场景。'
pubDate: 2026-06-08
updatedDate: 2026-10-15
category: '数据库'
tags:
  - MySQL
  - 索引
  - SQL 优化
draft: false
featured: true
---

慢查询是后端服务最常见的性能问题之一。绝大多数情况下，问题的根源不在 MySQL 本身，而在于索引设计不合理或 SQL 写法不当。

## 为什么是 B+ 树

InnoDB 使用 B+ 树作为索引结构，原因是它与磁盘的读写特性高度匹配：

- 树高很低，一张千万级的表通常只有 3 到 4 层，一次查找只需 3 到 4 次磁盘 IO。
- 叶子节点通过双向链表连接，范围查询可以直接顺序扫描。

### 聚簇索引与二级索引

| 索引类型 | 叶子节点存储的内容 | 说明 |
| --- | --- | --- |
| 聚簇索引（主键索引） | 整行数据 | 每张表只有一个 |
| 二级索引（辅助索引） | 索引列的值 + 主键值 | 查询非索引列需要回表 |

**回表**指先在二级索引上找到主键，再到聚簇索引中查找整行数据的过程。回表次数越多，随机 IO 越多，性能越差。

## 覆盖索引：避免回表

假设有一张订单表：

```sql
CREATE TABLE `order` (
  id           BIGINT       NOT NULL AUTO_INCREMENT,
  user_id      BIGINT       NOT NULL,
  status       TINYINT      NOT NULL DEFAULT 0,
  amount       DECIMAL(12, 2) NOT NULL,
  created_at   DATETIME     NOT NULL,
  PRIMARY KEY (id),
  KEY idx_user_status (user_id, status)
) ENGINE = InnoDB;
```

下面的查询需要回表，因为 `amount` 不在索引中：

```sql
SELECT id, amount FROM `order` WHERE user_id = 1001 AND status = 1;
```

把索引扩展为 `(user_id, status, amount)` 后，查询所需的所有列都在索引里，这就是**覆盖索引**。可以通过 EXPLAIN 的 `Extra` 列确认，出现 `Using index` 说明使用了覆盖索引。

## 最左前缀原则

联合索引 `(a, b, c)` 相当于提供了 `(a)`、`(a, b)`、`(a, b, c)` 三个索引。查询条件必须从索引的最左列开始连续匹配：

```sql
-- 可以使用索引
WHERE a = 1
WHERE a = 1 AND b = 2
WHERE a = 1 AND b = 2 AND c = 3

-- 无法使用索引（缺少最左列 a）
WHERE b = 2 AND c = 3
```

注意，遇到范围查询后面的列就无法继续使用索引。在 `WHERE a = 1 AND b > 10 AND c = 3` 中，`c` 无法参与索引查找。因此设计联合索引时，应把**等值条件的列放在前面，范围条件的列放在最后**。

## 用 EXPLAIN 分析查询

```sql
EXPLAIN SELECT * FROM `order` WHERE user_id = 1001;
```

重点关注以下几列：

| 列 | 含义 | 期望值 |
| --- | --- | --- |
| `type` | 访问类型 | `const`、`ref`、`range`，避免 `ALL` |
| `key` | 实际使用的索引 | 不为 `NULL` |
| `rows` | 预估扫描行数 | 越小越好 |
| `Extra` | 附加信息 | 避免 `Using filesort`、`Using temporary` |

`type` 列从好到差依次为：`system > const > eq_ref > ref > range > index > ALL`。出现 `ALL` 表示全表扫描，通常意味着需要优化。

## 常见的索引失效场景

1. **对索引列使用函数或运算**：`WHERE YEAR(created_at) = 2026` 应改写为范围查询。
2. **隐式类型转换**：字符串列与数字比较时，`WHERE phone = 13800000000` 会导致索引失效，应写成 `WHERE phone = '13800000000'`。
3. **前导模糊匹配**：`LIKE '%abc'` 无法使用索引，`LIKE 'abc%'` 可以。
4. **使用 `OR` 连接非索引列**：只要有一个列没有索引，整个查询就会退化为全表扫描。
5. **不满足最左前缀**：联合索引没有从第一列开始使用。

## 深分页优化

```sql
-- 偏移量越大，扫描并丢弃的行越多
SELECT * FROM `order` ORDER BY id LIMIT 1000000, 20;
```

改用**游标分页**（也叫键集分页），利用上一页的最后一条记录定位起点：

```sql
SELECT * FROM `order` WHERE id > 1000000 ORDER BY id LIMIT 20;
```

这种方式每次都从索引的起点开始扫描，耗时与页码无关。

## 索引设计的几点建议

- 优先为 `WHERE`、`ORDER BY`、`GROUP BY` 涉及的列建立索引，并尽量设计成覆盖索引。
- 区分度低的列（如性别、状态）单独建索引意义不大，但可以作为联合索引的一部分。
- 索引并非越多越好，每个索引都会降低写入速度并占用存储空间。
- 上线前用真实数据量执行 EXPLAIN 验证，而不是凭经验判断。
