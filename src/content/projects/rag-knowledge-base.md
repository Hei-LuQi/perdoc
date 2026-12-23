---
name: '企业知识库问答系统'
description: '基于 Spring AI 与 PGVector 构建的 RAG 问答服务，支持文档增量索引、混合检索与答案溯源。'
techStack:
  - Spring Boot 3
  - Spring AI
  - PostgreSQL / PGVector
  - Redis
  - Docker
githubUrl: https://github.com/your-name/rag-knowledge-base
status: 进行中
featured: true
order: 1
startDate: 2026-09-01
---

## 项目背景

团队内部的文档分散在多个系统中，新同事查找资料耗时较长。目标是搭建一个问答服务，让成员用自然语言提问，系统基于内部文档给出答案并标明来源。

## 核心功能

- **文档接入**：支持 Markdown、PDF 等格式，上传后自动切分并向量化。
- **增量索引**：按文档内容哈希判断是否变化，只重新处理发生变化的文档。
- **混合检索**：同时使用向量检索与关键词检索，通过倒数排名融合合并结果。
- **答案溯源**：每条回答附带引用的文档片段，便于用户核对原文。

## 技术要点

### 检索流程

```java
SearchRequest request = SearchRequest.builder()
    .query(question)
    .topK(6)
    .similarityThreshold(0.55)
    .build();

List<Document> passages = vectorStore.similaritySearch(request);
```

### 评估结果

使用 120 条人工编写的测试用例进行评估，下表是调整切分策略前后的对比：

| 指标 | 调整前 | 调整后 |
| --- | --- | --- |
| 首个相关片段命中率 | 71% | 89% |
| 平均响应时间 | 2.4s | 1.6s |

## 后续计划

- [ ] 接入 MCP，把内部系统的查询能力暴露为标准工具
- [ ] 增加对话历史的上下文改写
