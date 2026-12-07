import type { CallbackManagerForLLMRun } from '@langchain/core/callbacks/manager'
import { AIMessage, type BaseMessage } from '@langchain/core/messages'
import { BaseChatModel } from '@langchain/core/language_models/chat_models'
import type { ChatResult } from '@langchain/core/outputs'

import { ZhihuClient } from '../zhihuClient.js'

type ZhidaRole = 'system' | 'user' | 'assistant'

/**
 * 把知乎直答包装成一个 LangChain ChatModel。
 *
 * 为什么不直接用 `@langchain/openai` 的 ChatOpenAI：直答要求每次请求带新的
 * `X-Request-Timestamp`，而 ChatOpenAI 的 defaultHeaders 是构造时固定的，
 * 时间戳会过期。这里复用现有 `ZhihuClient`（鉴权、限流、错误映射都已就绪），
 * 只做一层薄适配，鉴权逻辑只有一份。
 */
export class ZhidaChatModel extends BaseChatModel {
  private readonly client: ZhihuClient

  constructor(client: ZhihuClient = new ZhihuClient()) {
    super({})
    this.client = client
  }

  _llmType(): string {
    return 'zhihu-zhida'
  }

  async _generate(
    messages: BaseMessage[],
    _options: this['ParsedCallOptions'],
    _runManager?: CallbackManagerForLLMRun,
  ): Promise<ChatResult> {
    const content = await this.client.chatCompletion(messages.map(toZhidaMessage))
    return {
      generations: [{ text: content, message: new AIMessage(content) }],
    }
  }
}

/**
 * LangChain 的 BaseMessage 角色名（human / ai）与直答接口的（user / assistant）不同，
 * 这里做一次显式映射；认不出的角色按 user 处理，宁可多问一句也不丢上下文。
 */
function toZhidaMessage(message: BaseMessage): { role: ZhidaRole; content: string } {
  const type = message._getType()
  const role: ZhidaRole = type === 'system' ? 'system' : type === 'ai' ? 'assistant' : 'user'
  return { role, content: stringifyContent(message.content) }
}

/** 内容可能是分段数组（多模态），这里只要纯文本 */
function stringifyContent(content: BaseMessage['content']): string {
  if (typeof content === 'string') {
    return content
  }
  return content
    .map((part) => (typeof part === 'string' ? part : 'text' in part ? part.text : ''))
    .join(' ')
}
