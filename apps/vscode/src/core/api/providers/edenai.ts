import { edenaiDefaultModelId, edenaiDefaultModelInfo, ModelInfo } from "@shared/api"
import { calculateApiCostOpenAI } from "@utils/cost"
import OpenAI from "openai"
import { ClineStorageMessage } from "@/shared/messages/content"
import { createOpenAIClient } from "@/shared/net"
import { ApiHandler, CommonApiHandlerOptions } from "../index"
import { withRetry } from "../retry"
import { convertToOpenAiMessages } from "../transform/openai-format"
import { ApiStream } from "../transform/stream"

export const EDENAI_DEFAULT_BASE_URL = "https://api.edenai.run/v3"

interface EdenAiHandlerOptions extends CommonApiHandlerOptions {
	edenaiBaseUrl?: string
	edenaiApiKey?: string
	reasoningEffort?: string
	edenaiModelId?: string
	edenaiModelInfo?: ModelInfo
}

/**
 * Eden AI is an OpenAI-compatible multi-provider gateway. The handler is a thin
 * OpenAI client pointed at `https://api.edenai.run/v3` with the user's Eden AI key.
 */
export class EdenAiHandler implements ApiHandler {
	private options: EdenAiHandlerOptions
	private client: OpenAI | undefined

	constructor(options: EdenAiHandlerOptions) {
		this.options = options
	}

	private ensureClient(): OpenAI {
		if (!this.client) {
			if (!this.options.edenaiApiKey) {
				throw new Error("Eden AI API key is required")
			}
			try {
				this.client = createOpenAIClient({
					baseURL: this.options.edenaiBaseUrl || EDENAI_DEFAULT_BASE_URL,
					apiKey: this.options.edenaiApiKey,
					defaultHeaders: {
						"HTTP-Referer": "https://cline.bot",
						"X-Title": "Cline",
					},
				})
			} catch (error: any) {
				throw new Error(`Error creating Eden AI client: ${error.message}`)
			}
		}
		return this.client
	}

	@withRetry()
	async *createMessage(systemPrompt: string, messages: ClineStorageMessage[]): ApiStream {
		const client = this.ensureClient()
		const model = this.getModel()

		const openAiMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
			{ role: "system", content: systemPrompt },
			...convertToOpenAiMessages(messages),
		]

		const stream = await client.chat.completions.create({
			model: model.id,
			max_tokens: model.info.maxTokens || undefined,
			messages: openAiMessages,
			temperature: 0,
			stream: true,
			stream_options: { include_usage: true },
		})

		let lastUsage: OpenAI.CompletionUsage | undefined
		for await (const chunk of stream) {
			const delta = chunk.choices?.[0]?.delta
			if (delta?.content) {
				yield { type: "text", text: delta.content }
			}
			if (delta && "reasoning_content" in delta && delta.reasoning_content) {
				yield { type: "reasoning", reasoning: (delta.reasoning_content as string | undefined) || "" }
			}
			if (chunk.usage) {
				lastUsage = chunk.usage
			}
		}

		if (lastUsage) {
			const inputTokens = lastUsage.prompt_tokens || 0
			const outputTokens = lastUsage.completion_tokens || 0
			const cacheReadTokens = (lastUsage as any).prompt_tokens_details?.cached_tokens || undefined
			const totalCost = calculateApiCostOpenAI(model.info, inputTokens, outputTokens, undefined, cacheReadTokens)
			yield {
				type: "usage",
				inputTokens,
				outputTokens,
				cacheReadTokens,
				totalCost,
			}
		}
	}

	getModel(): { id: string; info: ModelInfo } {
		const modelId = this.options.edenaiModelId
		const modelInfo = this.options.edenaiModelInfo
		if (modelId && modelInfo) {
			return { id: modelId, info: modelInfo }
		}
		return { id: edenaiDefaultModelId, info: edenaiDefaultModelInfo }
	}
}
