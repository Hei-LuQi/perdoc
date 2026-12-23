---
title: 'Spring Boot 自动配置原理：从 @SpringBootApplication 到条件装配'
description: '拆解 Spring Boot 自动配置的完整链路：自动配置导入、条件注解、Bean 加载顺序，以及如何编写一个自定义 Starter。'
pubDate: 2026-04-21
category: 'Spring 生态'
tags:
  - Spring Boot
  - 自动配置
  - Starter
draft: false
featured: true
---

“约定优于配置”是 Spring Boot 最广为人知的特性，但很多人只知道怎么用，不清楚它为什么能生效。本文沿着源码链路梳理自动配置的完整过程。

## 入口：三个注解的组合

```java
@SpringBootApplication
public class Application {
    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}
```

`@SpringBootApplication` 是一个组合注解，核心是其中的 `@EnableAutoConfiguration`：

```java
@Import(AutoConfigurationImportSelector.class)
public @interface EnableAutoConfiguration {
    // ...
}
```

`AutoConfigurationImportSelector` 负责在容器启动时**批量导入自动配置类**。

## 自动配置类从哪里来

Spring Boot 2.7 之后，自动配置类的清单统一记录在固定文件中：

```text
META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
```

文件内容是每行一个全限定类名：

```text
org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration
org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration
org.springframework.boot.autoconfigure.web.servlet.WebMvcAutoConfiguration
```

`spring-boot-autoconfigure` 模块里有一百多个这样的配置类，但它们并不会全部生效，**筛选工作由条件注解完成**。

## 条件注解：按需装配的核心

以 `RedisAutoConfiguration` 为例，简化后的结构如下：

```java
@AutoConfiguration
@ConditionalOnClass(RedisOperations.class)          // 类路径存在 Redis 客户端才生效
@EnableConfigurationProperties(RedisProperties.class) // 绑定 spring.redis.* 配置
public class RedisAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean(name = "redisTemplate") // 用户没有自定义时才提供默认实现
    public RedisTemplate<Object, Object> redisTemplate(RedisConnectionFactory factory) {
        RedisTemplate<Object, Object> template = new RedisTemplate<>();
        template.setConnectionFactory(factory);
        return template;
    }
}
```

三个注解各司其职：

- `@ConditionalOnClass`：依赖存在时才装配，这就是引入 Starter 后功能“自动出现”的原因。
- `@ConditionalOnMissingBean`：给用户留出覆盖的余地，自己定义了同类型的 Bean，默认实现就会退让。
- `@ConditionalOnProperty`：根据配置项决定是否生效，例如 `spring.main.web-application-type`。

## 加载顺序

部分自动配置类之间存在依赖，通过 `@AutoConfiguration` 的属性声明先后关系：

```java
@AutoConfiguration(before = SecurityAutoConfiguration.class, after = RedisAutoConfiguration.class)
public class MyAutoConfiguration {
}
```

默认实现通常标注为 `@ConditionalOnMissingBean`，必须**晚于**用户的配置类加载，否则判断不到用户定义的 Bean。

## 编写自定义 Starter

假设要把一个“接口限流”模块封装成 Starter，目录结构如下：

```text
rate-limit-spring-boot-starter
├── RateLimitAutoConfiguration.java
├── RateLimitProperties.java
├── RateLimitInterceptor.java
└── src/main/resources/META-INF/spring/
    └── org.springframework.boot.autoconfigure.AutoConfiguration.imports
```

配置属性类：

```java
@ConfigurationProperties(prefix = "rate-limit")
public class RateLimitProperties {
    /** 每秒允许的请求数，默认 100 */
    private int permitsPerSecond = 100;
    // getter / setter 省略
}
```

自动配置类：

```java
@AutoConfiguration
@ConditionalOnClass(RateLimitInterceptor.class)
@EnableConfigurationProperties(RateLimitProperties.class)
public class RateLimitAutoConfiguration implements WebMvcConfigurer {

    private final RateLimitProperties properties;

    public RateLimitAutoConfiguration(RateLimitProperties properties) {
        this.properties = properties;
    }

    @Bean
    @ConditionalOnMissingBean
    public RateLimitInterceptor rateLimitInterceptor() {
        return new RateLimitInterceptor(properties.getPermitsPerSecond());
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(rateLimitInterceptor()).addPathPatterns("/**");
    }
}
```

最后，把 `RateLimitAutoConfiguration` 的全限定名写进 `AutoConfiguration.imports` 文件。其他项目只需引入依赖并配置 `rate-limit.permits-per-second`，即可启用限流。

## 排查技巧

启动应用时加上 `--debug` 参数，Spring Boot 会输出 **条件评估报告（Condition Evaluation Report）**：

```bash
java -jar app.jar --debug
```

报告中会列出 `Positive matches`（生效的配置）和 `Negative matches`（未生效的配置及原因），是排查“为什么我的自动配置没生效”的第一工具。

## 小结

1. `@EnableAutoConfiguration` 通过 `AutoConfigurationImportSelector` 读取 `AutoConfiguration.imports`。
2. 条件注解负责筛选，`@ConditionalOnMissingBean` 为用户预留了覆盖空间。
3. 自定义 Starter 的关键只有三件事：配置类、属性类、注册文件。
