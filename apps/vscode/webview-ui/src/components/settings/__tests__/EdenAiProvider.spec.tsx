import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { ModelsServiceClient } from "@/services/grpc-client"
import { EdenAiProvider } from "../providers/EdenAiProvider"

// Mock the gRPC client used by the model picker to fetch the model list
vi.mock("@/services/grpc-client", () => ({
	ModelsServiceClient: {
		refreshEdenAiModels: vi.fn(),
	},
}))

// Mock the config handlers (we only assert on rendering here)
vi.mock("../utils/useApiConfigurationHandlers", () => ({
	useApiConfigurationHandlers: () => ({
		handleFieldChange: vi.fn(),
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
		setEdenaiModels: vi.fn(),
	} as any)
}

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
})
