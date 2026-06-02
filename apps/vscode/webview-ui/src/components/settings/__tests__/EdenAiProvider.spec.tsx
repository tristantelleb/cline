import { edenaiDefaultBaseUrl, edenaiDefaultModelId, edenaiEuBaseUrl } from "@shared/api"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { ModelsServiceClient } from "@/services/grpc-client"
import { EdenAiProvider } from "../providers/EdenAiProvider"

// Shared spies so tests can assert what the component wrote / fetched.
const { handleFieldChange, setEdenaiModels } = vi.hoisted(() => ({
	handleFieldChange: vi.fn(),
	setEdenaiModels: vi.fn(),
}))

// Mock the gRPC client used by the model picker to fetch the model list
vi.mock("@/services/grpc-client", () => ({
	ModelsServiceClient: {
		refreshEdenAiModels: vi.fn(),
	},
}))

// Mock the config handlers (we assert on handleFieldChange for the EU toggle)
vi.mock("../utils/useApiConfigurationHandlers", () => ({
	useApiConfigurationHandlers: () => ({
		handleFieldChange,
		handleModeFieldsChange: vi.fn(),
	}),
}))

// Mock the extension state so we can drive apiConfiguration per test
vi.mock("../../../context/ExtensionStateContext", async (importOriginal) => {
	const actual = (await importOriginal()) as Record<string, any>
	return {
		...actual,
		useExtensionState: vi.fn(),
	}
})

const mockState = (apiConfiguration: Record<string, any>) => {
	vi.mocked(useExtensionState).mockReturnValue({
		apiConfiguration,
		edenaiModels: {},
		setEdenaiModels,
	} as any)
}

const getToggle = () => screen.getByText("Use EU models only").closest("vscode-checkbox") as HTMLElement

describe("EdenAiProvider", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.mocked(ModelsServiceClient.refreshEdenAiModels).mockResolvedValue({ models: {} } as any)
		//@ts-expect-error - vscode is not defined in the test global namespace
		global.vscode = { postMessage: vi.fn() }
		mockState({
			planModeApiProvider: "edenai",
			actModeApiProvider: "edenai",
			edenaiApiKey: "test-key",
			planModeEdenaiModelId: "openai/gpt-4o",
			actModeEdenaiModelId: "openai/gpt-4o",
		})
	})

	it("renders the Eden AI API key field", () => {
		render(<EdenAiProvider currentMode="plan" showModelOptions={true} />)
		expect(screen.getByPlaceholderText("Enter API Key...")).toBeInTheDocument()
	})

	it("renders the searchable model picker", async () => {
		render(<EdenAiProvider currentMode="plan" showModelOptions={true} />)
		await waitFor(() => expect(ModelsServiceClient.refreshEdenAiModels).toHaveBeenCalled())
		expect(screen.getAllByPlaceholderText("Search and select a model...").length).toBeGreaterThan(0)
	})

	it("renders the 'Use EU models only' toggle, unchecked by default", () => {
		render(<EdenAiProvider currentMode="plan" showModelOptions={true} />)
		const toggle = getToggle()
		expect(toggle).toBeInTheDocument()
		expect((toggle as any).checked).toBeFalsy()
	})

	it("checks the EU toggle when the base URL is the EU endpoint", () => {
		mockState({
			planModeApiProvider: "edenai",
			actModeApiProvider: "edenai",
			edenaiApiKey: "test-key",
			edenaiBaseUrl: edenaiEuBaseUrl,
			planModeEdenaiModelId: "openai/gpt-4o",
			actModeEdenaiModelId: "openai/gpt-4o",
		})
		render(<EdenAiProvider currentMode="plan" showModelOptions={true} />)
		expect((getToggle() as any).checked).toBe(true)
	})

	it("writes the EU base URL when the toggle is enabled", () => {
		render(<EdenAiProvider currentMode="plan" showModelOptions={true} />)
		const toggle = getToggle()
		act(() => {
			;(toggle as any).checked = true
			fireEvent(toggle, new Event("change", { bubbles: true }))
		})
		expect(handleFieldChange).toHaveBeenCalledWith("edenaiBaseUrl", edenaiEuBaseUrl)
	})

	it("writes the explicit global base URL when the toggle is disabled (not undefined)", () => {
		mockState({
			planModeApiProvider: "edenai",
			actModeApiProvider: "edenai",
			edenaiApiKey: "test-key",
			edenaiBaseUrl: edenaiEuBaseUrl,
			planModeEdenaiModelId: "openai/gpt-4o",
			actModeEdenaiModelId: "openai/gpt-4o",
		})
		render(<EdenAiProvider currentMode="plan" showModelOptions={true} />)
		const toggle = getToggle()
		act(() => {
			;(toggle as any).checked = false
			fireEvent(toggle, new Event("change", { bubbles: true }))
		})
		expect(handleFieldChange).toHaveBeenCalledWith("edenaiBaseUrl", edenaiDefaultBaseUrl)
	})

	it("includes the default model in the list in global mode", async () => {
		render(<EdenAiProvider currentMode="plan" showModelOptions={true} />)
		await waitFor(() => expect(setEdenaiModels).toHaveBeenCalled())
		const lastList = setEdenaiModels.mock.calls.at(-1)?.[0]
		expect(lastList).toHaveProperty(edenaiDefaultModelId)
	})

	it("excludes the default model from the list in EU-only mode", async () => {
		mockState({
			planModeApiProvider: "edenai",
			actModeApiProvider: "edenai",
			edenaiApiKey: "test-key",
			edenaiBaseUrl: edenaiEuBaseUrl,
		})
		render(<EdenAiProvider currentMode="plan" showModelOptions={true} />)
		await waitFor(() => expect(setEdenaiModels).toHaveBeenCalled())
		const lastList = setEdenaiModels.mock.calls.at(-1)?.[0]
		expect(lastList).not.toHaveProperty(edenaiDefaultModelId)
	})
})
