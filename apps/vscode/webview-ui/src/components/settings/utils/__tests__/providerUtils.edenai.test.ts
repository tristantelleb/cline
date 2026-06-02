import { edenaiDefaultModelId, edenaiDefaultModelInfo, edenaiEuBaseUrl } from "@shared/api"
import { ApiConfiguration } from "@shared/api"
import { describe, expect, it } from "vitest"
import { normalizeApiConfiguration } from "../providerUtils"

// Base config that selects the Eden AI provider in plan mode.
const baseConfig = (overrides: Partial<ApiConfiguration> = {}): ApiConfiguration =>
	({
		planModeApiProvider: "edenai",
		actModeApiProvider: "edenai",
		...overrides,
	}) as ApiConfiguration

describe("normalizeApiConfiguration – Eden AI", () => {
	describe("global mode (no EU base URL)", () => {
		it("falls back to the default model when none is chosen", () => {
			const { selectedModelId, selectedModelInfo } = normalizeApiConfiguration(baseConfig(), "plan")
			expect(selectedModelId).toBe(edenaiDefaultModelId)
			expect(selectedModelInfo).toEqual(edenaiDefaultModelInfo)
		})

		it("keeps an explicitly chosen model", () => {
			const { selectedModelId } = normalizeApiConfiguration(
				baseConfig({ planModeEdenaiModelId: "anthropic/claude-3-5-sonnet-latest" }),
				"plan",
			)
			expect(selectedModelId).toBe("anthropic/claude-3-5-sonnet-latest")
		})
	})

	describe("EU-only mode", () => {
		const euConfig = (overrides: Partial<ApiConfiguration> = {}) =>
			baseConfig({ edenaiBaseUrl: edenaiEuBaseUrl, ...overrides })

		it("does NOT fall back to the global default model", () => {
			const { selectedModelId } = normalizeApiConfiguration(euConfig(), "plan")
			expect(selectedModelId).toBe("")
		})

		it("drops the global default model even if it was the stored selection", () => {
			const { selectedModelId } = normalizeApiConfiguration(
				euConfig({ planModeEdenaiModelId: edenaiDefaultModelId }),
				"plan",
			)
			expect(selectedModelId).toBe("")
		})

		it("keeps a real EU model that was chosen", () => {
			const { selectedModelId } = normalizeApiConfiguration(
				euConfig({ planModeEdenaiModelId: "mistral/mistral-large-latest" }),
				"plan",
			)
			expect(selectedModelId).toBe("mistral/mistral-large-latest")
		})
	})
})
