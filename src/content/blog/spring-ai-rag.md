---
title: '用 Spring AI 实现 RAG：从文档切分到检索增强生成'
description: '以 Spring AI 为例，完整走通 RAG 的两个阶段：离线构建向量索引，在线检索相关片段并注入提示词，让大模型基于私有资料回答问题。'
pubDate: 2026-10-26
category: 'AI 工程'
tags:
  - Spring AI
  - RAG
  - 向量数据库
draft: false
featured: true
image: ../../assets/images/rag-pipeline-cover.png
---

大模型的知识来自训练数据，它不了解企业内部文档，也容易在不知道答案时“编造”。**检索增强生成（Retrieval-Augmented Generation，RAG）** 的思路很简单：先把相关资料找出来，再把资料连同问题一起交给模型，让模型“开卷答题”。

整个流程分为离线与在线两个阶段：

![RAG 流程图：离线阶段把文档切分、向量化并写入向量库；在线阶段检索相关片段并注入提示词](../../assets/images/rag-flow.svg)

## 离线阶段：构建索引

### 1. 读取与切分文档

```java
List<Document> documents = new TikaDocumentReader(
    new ClassPathResource("docs/product-faq.md")
).read();

// 每个片段约 300 个 token，相邻片段重叠 50 个 token
TokenTextSplitter splitter = TokenTextSplitter.builder()
    .withChunkSize(300)
    .withMinChunkSizeChars(100)
    .build();
List<Document> chunks = splitter.apply(documents);
```

切分是 RAG 效果的关键。片段太大，会混入无关内容并浪费上下文窗口；片段太小，又会丢失上下文。带重叠的切分可以避免一句话被硬生生截断。

### 2. 向量化并写入向量库

```java
@Bean
public VectorStore vectorStore(EmbeddingModel embeddingModel) {
    return SimpleVectorStore.builder(embeddingModel).build();
}

// 写入时，EmbeddingModel 会自动把每个片段转换成向量
vectorStore.add(chunks);
```

`EmbeddingModel` 负责把文本转换为固定长度的向量，语义相近的文本在向量空间中距离也相近。生产环境通常把 `SimpleVectorStore` 替换为 PGVector、Milvus 或 Elasticsearch 等持久化方案。

## 在线阶段：检索增强生成

### 1. 声明检索顾问

Spring AI 把 RAG 抽象为 `Advisor`，它会在请求发送给模型之前自动完成检索与提示词拼装：

```java
@Bean
public ChatClient chatClient(ChatModel chatModel, VectorStore vectorStore) {
    return ChatClient.builder(chatModel)
        .defaultAdvisors(new QuestionAnswerAdvisor(vectorStore,
            SearchRequest.builder()
                .topK(4)                        // 返回最相关的 4 个片段
                .similarityThreshold(0.5)       // 相似度低于阈值的结果直接丢弃
                .build()))
        .build();
}
```

### 2. 提问

```java
String answer = chatClient.prompt()
    .user("退款需要多长时间到账？")
    .call()
    .content();
```

`QuestionAnswerAdvisor` 实际发送给模型的提示词大致如下：

```text
以下上下文信息来自知识库，请仅依据上下文回答问题。
如果上下文中没有相关信息，请直接说明无法回答，不要猜测。

上下文信息：
[片段 1] 退款将在审核通过后 3 到 5 个工作日内原路退回……
[片段 2] ……

问题：退款需要多长时间到账？
```

## 提升效果的几个方向

| 问题 | 现象 | 改进方法 |
| --- | --- | --- |
| 召回不准 | 检索到的片段与问题无关 | 调整切分大小；提高 `similarityThreshold` |
| 召回不全 | 答案分散在多个片段中 | 增大 `topK`；改用混合检索（向量 + 关键词） |
| 回答不忠实 | 模型输出上下文中没有的内容 | 在提示词中明确要求“仅依据上下文回答” |
| 问题表述不清 | 用户提问过短或含糊 | 查询改写：先让模型把问题补全为独立问题 |

## 需要注意的工程问题

1. **知识更新**：源文档变化后需要重新切分并向量化，建议记录文档版本或内容哈希，做增量更新。
2. **评估闭环**：准备一组“问题、标准答案、应命中文档”的测试集，每次调整参数后回归验证，不要凭感觉调参。
3. **可观测性**：记录每次请求的检索片段、相似度和耗时，出现错误答案时可以快速定位是检索问题还是生成问题。

## 小结

RAG 的核心只有两步：**检索出相关内容**，**让模型基于这些内容回答**。Spring AI 通过 `VectorStore` 与 `Advisor` 把这两步封装成了少量配置。真正决定效果的，是文档切分策略、检索参数以及持续的评估。
