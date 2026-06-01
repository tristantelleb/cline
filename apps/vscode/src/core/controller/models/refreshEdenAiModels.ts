import { EmptyRequest } from "@shared/proto/cline/common"
import { OpenRouterCompatibleModelInfo, OpenRouterModelInfo } from "@shared/proto/cline/models"
import axios from "axios"
import { getAxiosSettings } from "@/shared/net"
import { Logger } from "@/shared/services/Logger"
import { Controller } from ".."

export const EDENAI_DEFAULT_BASE_URL = "https://api.edenai.run/v3"

/**
 * Refreshes the Eden AI models and returns the updated model list.
 * Eden AI exposes an OpenAI-compatible `/models` endpoint that returns
 * `{ data: [{ id, context_length, capabilities, pricing, description }, ...] }`.
 * @param controller The controller instance
 * @param request Empty request object
 * @returns Response containing the Eden AI models
 */
export async function refreshEdenAiModels(controller: Controller, _: EmptyRequest): Promise<OpenRouterCompatibleModelInfo> {
	// Eden AI prices are expressed per single token; convert to price per 1M tokens.
	const parsePrice = (price: any) => {
		if (price) {
			return Number.parseFloat(price) * 1_000_000
		}
		return undefined
	}

	const models: Record<string, OpenRouterModelInfo> = {}
	try {
		const apiKey = controller.stateManager.getSecretKey("edenaiApiKey")
		const baseUrl = controller.stateManager.getGlobalSettingsKey("edenaiBaseUrl") || EDENAI_DEFAULT_BASE_URL

		const url = new URL("models", baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`).toString()

		const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined
		const response = await axios.get(url, { headers, ...getAxiosSettings() })
		if (response.data?.data) {
			for (const model of response.data.data) {
				const caps = model.capabilities ?? {}
				const pricing = model.pricing ?? {}
				const modelInfo: OpenRouterModelInfo = OpenRouterModelInfo.create({
					maxTokens: model.max_output_tokens || undefined,
					contextWindow: model.context_length,
					supportsImages: (caps.input_modalities ?? []).includes("image") || undefined,
					supportsPromptCache: caps.supports_prompt_caching || undefined,
					inputPrice: parsePrice(pricing.input_cost_per_token) || 0,
					outputPrice: parsePrice(pricing.output_cost_per_token) || 0,
					cacheWritesPrice: parsePrice(pricing.cache_creation_input_token_cost) || 0,
					cacheReadsPrice: parsePrice(pricing.cache_read_input_token_cost) || 0,
					description: model.description,
				})
				models[model.id] = modelInfo
			}
			Logger.log("Eden AI models fetched", models)
		} else {
			Logger.error("Invalid response from Eden AI API")
		}
	} catch (error) {
		Logger.error("Error fetching Eden AI models:", error)
	}

	return OpenRouterCompatibleModelInfo.create({ models })
}
