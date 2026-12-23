---
name: '网关限流插件'
description: '基于 Spring Cloud Gateway 的分布式限流插件，支持按接口、用户与 IP 维度配置限流规则。'
techStack:
  - Spring Boot 3
  - Spring Cloud Gateway
  - Redis
  - Lua
status: 维护中
featured: false
order: 3
startDate: 2025-06-01
---

## 项目背景

网关缺少统一的限流能力，各业务服务各自实现，规则分散且难以调整。这个插件把限流逻辑集中到网关层，通过配置即可生效。

## 核心功能

- **多种限流维度**：按接口路径、用户 ID、客户端 IP 分别限流。
- **滑动窗口算法**：使用 Redis 与 Lua 脚本实现，保证计数操作的原子性。
- **动态配置**：限流规则存放在配置中心，修改后无需重启即可生效。
- **被限流响应**：返回 HTTP 429，并在响应头中携带剩余配额与重置时间。

## 技术要点

### 滑动窗口的 Lua 脚本

```lua
-- KEYS[1]: 限流 key   ARGV[1]: 当前时间戳(毫秒)   ARGV[2]: 窗口大小(毫秒)   ARGV[3]: 最大请求数
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])

redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, now - window)
local count = redis.call('ZCARD', KEYS[1])
if count < limit then
  redis.call('ZADD', KEYS[1], now, now)
  redis.call('PEXPIRE', KEYS[1], window)
  return 1
end
return 0
```

脚本在 Redis 中一次性执行，判断与写入之间不会被打断，因此计数是准确的。

## 已知不足

- 当前只支持固定阈值限流，尚未实现预热与平滑限流。
- 限流规则变更后依赖配置中心的推送延迟，存在几秒的生效延迟。
