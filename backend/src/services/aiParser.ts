import { AiAnalysisSchema, type AiAnalysis } from '../schemas/roundtable.js'
import { AppError } from '../utils/errors.js'

export interface AiSourceForPrompt {
  id: string
  title: string
  author?: string
  url: string
  excerpt: string
}

export function buildAiPrompt(query: string, sources: AiSourceForPrompt[]) {
  const sourceText = sources
    .map(
      (source) =>
        `[${source.id}] ${source.title}\n作者：${source.author || '未知'}\n摘要：${source.excerpt}\n链接：${source.url}`,
    )
    .join('\n\n')

  return `请分析这个问题：${query}

以下是检索到的知乎资料。只能引用这些资料，不要补充资料之外的事实：
${sourceText}

请只返回合法 JSON，不要 Markdown、解释文字或代码块。JSON 格式如下：
{
  "summary": "不超过 120 字的中立总结",
  "viewpoints": [
    {
      "id": "v1",
      "label": "大观点名称",
      "summary": "大观点摘要",
      "subViewpoints": [
        {
          "id": "sv1",
          "label": "子观点名称",
          "summary": "子观点摘要",
          "arguments": [{"text": "论据", "sourceIds": ["s1"]}],
          "conditions": ["成立条件"],
          "risks": ["潜在风险"],
          "sourceIds": ["s1"],
          "confidence": 0.8
        }
      ],
      "sourceIds": ["s1"],
      "confidence": 0.8
    }
  ]
}

要求：按资料中真实存在的差异形成一个或多个大观点；不要为了凑正反两方而编造观点；相近观点合并到同一个大观点下，并在 subViewpoints 中拆分不同原因或条件；sourceIds 只能使用资料中的 ID；资料不足时减少断言，不要编造事实。`
}

export function parseAiAnalysis(content: string, allowedSourceIds: string[] = []): AiAnalysis {
  const jsonText = extractJsonObject(content)
  let parsed: unknown

  try {
    parsed = JSON.parse(jsonText)
  } catch {
    throw new AppError(502, 'AI_OUTPUT_INVALID', 'AI 返回的内容不是有效 JSON。')
  }

  const result = AiAnalysisSchema.safeParse(parsed)
  if (!result.success) {
    throw new AppError(502, 'AI_OUTPUT_INVALID', 'AI 返回的观点结构不完整，请稍后重试。', result.error.flatten())
  }

  if (allowedSourceIds.length > 0) {
    const allowed = new Set(allowedSourceIds)
    const invalidSourceId = result.data.viewpoints
      .flatMap((viewpoint) => [
        viewpoint.sourceIds,
        ...viewpoint.subViewpoints.flatMap((subViewpoint) => [
          subViewpoint.sourceIds,
          ...subViewpoint.arguments.map((argument) => argument.sourceIds),
        ]),
      ])
      .flat()
      .find((sourceId) => !allowed.has(sourceId))
    if (invalidSourceId) {
      throw new AppError(502, 'AI_OUTPUT_INVALID', 'AI 引用了不存在的来源。', { invalidSourceId })
    }
  }
  return result.data
}

function extractJsonObject(content: string) {
  const cleaned = content.replace(/^\uFEFF/, '').trim()
  const start = cleaned.indexOf('{')
  if (start < 0) {
    throw new AppError(502, 'AI_OUTPUT_INVALID', 'AI 返回中没有找到 JSON 对象。')
  }

  let depth = 0
  let inString = false
  let escaped = false

  for (let index = start; index < cleaned.length; index += 1) {
    const char = cleaned[index]
    if (inString) {
      if (escaped) {
        escaped = false
      } else if (char === '\\') {
        escaped = true
      } else if (char === '"') {
        inString = false
      }
      continue
    }

    if (char === '"') {
      inString = true
    } else if (char === '{') {
      depth += 1
    } else if (char === '}') {
      depth -= 1
      if (depth === 0) {
        return cleaned.slice(start, index + 1)
      }
    }
  }

  throw new AppError(502, 'AI_OUTPUT_INVALID', 'AI 返回的 JSON 不完整。')
}
