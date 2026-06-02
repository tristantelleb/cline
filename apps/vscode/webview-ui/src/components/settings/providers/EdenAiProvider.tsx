import { edenaiDefaultBaseUrl, edenaiEuBaseUrl } from "@shared/api"
import { Mode } from "@shared/storage/types"
import { VSCodeCheckbox } from "@vscode/webview-ui-toolkit/react"
import { useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { ApiKeyField } from "../common/ApiKeyField"
import EdenAiModelPicker from "../EdenAiModelPicker"
import { useApiConfigurationHandlers } from "../utils/useApiConfigurationHandlers"

/**
 * Props for the EdenAiProvider component
 */
interface EdenAiProviderProps {
	showModelOptions: boolean
	isPopup?: boolean
	currentMode: Mode
}

/**
 * The Eden AI provider configuration component
 */
export const EdenAiProvider = ({ showModelOptions, isPopup, currentMode }: EdenAiProviderProps) => {
	const { apiConfiguration } = useExtensionState()
	const { handleFieldChange } = useApiConfigurationHandlers()

	const [euModelsOnly, setEuModelsOnly] = useState(apiConfiguration?.edenaiBaseUrl === edenaiEuBaseUrl)

	return (
		<div style={{ display: "flex", flexDirection: "column" }}>
			<ApiKeyField
				initialValue={apiConfiguration?.edenaiApiKey || ""}
				onChange={(value) => handleFieldChange("edenaiApiKey", value)}
				providerName="Eden AI"
				signupUrl="https://app.edenai.run/settings/api-keys"
			/>
			<VSCodeCheckbox
				checked={euModelsOnly}
				onChange={(e: any) => {
					const isChecked = e.target.checked === true
					setEuModelsOnly(isChecked)
					// Write an explicit URL in both directions. The state layer skips `undefined`
					// values on update, so clearing to `undefined` would leave the EU URL stored
					// and keep routing to the EU endpoint.
					handleFieldChange("edenaiBaseUrl", isChecked ? edenaiEuBaseUrl : edenaiDefaultBaseUrl)
				}}>
				Use EU models only
			</VSCodeCheckbox>
			<p style={{ fontSize: "12px", marginTop: 3, color: "var(--vscode-descriptionForeground)" }}>
				Routes requests through Eden AI's EU endpoint and limits the model list to EU-resident models.
			</p>
			{showModelOptions && <EdenAiModelPicker currentMode={currentMode} isPopup={isPopup} />}
		</div>
	)
}
