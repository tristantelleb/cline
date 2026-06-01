import { Mode } from "@shared/storage/types"
import { VSCodeCheckbox } from "@vscode/webview-ui-toolkit/react"
import { useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { ApiKeyField } from "../common/ApiKeyField"
import { DebouncedTextField } from "../common/DebouncedTextField"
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

	const [edenaiEndpointSelected, setEdenaiEndpointSelected] = useState(!!apiConfiguration?.edenaiBaseUrl)

	return (
		<div style={{ display: "flex", flexDirection: "column" }}>
			<ApiKeyField
				initialValue={apiConfiguration?.edenaiApiKey || ""}
				onChange={(value) => handleFieldChange("edenaiApiKey", value)}
				providerName="Eden AI"
				signupUrl="https://app.edenai.run/admin/account/settings"
			/>
			<VSCodeCheckbox
				checked={edenaiEndpointSelected}
				onChange={(e: any) => {
					const isChecked = e.target.checked === true
					setEdenaiEndpointSelected(isChecked)

					if (!isChecked) {
						handleFieldChange("edenaiBaseUrl", undefined)
					}
				}}>
				Use custom base URL
			</VSCodeCheckbox>
			{edenaiEndpointSelected && (
				<DebouncedTextField
					initialValue={apiConfiguration?.edenaiBaseUrl ?? ""}
					onChange={(value) => {
						if (value.length === 0) {
							handleFieldChange("edenaiBaseUrl", undefined)
						} else {
							handleFieldChange("edenaiBaseUrl", value)
						}
					}}
					placeholder="Default: https://api.edenai.run/v3"
					style={{ width: "100%", marginBottom: 5 }}
					type="text"
				/>
			)}
			{showModelOptions && <EdenAiModelPicker currentMode={currentMode} isPopup={isPopup} />}
		</div>
	)
}
