import { edenaiDefaultModelId, edenaiDefaultModelInfo, edenaiEuBaseUrl } from "@shared/api"
import { EmptyRequest } from "@shared/proto/cline/common"
import { Mode } from "@shared/storage/types"
import { VSCodeLink, VSCodeTextField } from "@vscode/webview-ui-toolkit/react"
import Fuse from "fuse.js"
import React, { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react"
import styled from "styled-components"
import { useExtensionState } from "../../context/ExtensionStateContext"
import { ModelsServiceClient } from "../../services/grpc-client"
import { highlight } from "../history/HistoryView"
import { ModelInfoView } from "./common/ModelInfoView"
import { getModeSpecificFields, normalizeApiConfiguration } from "./utils/providerUtils"
import { useApiConfigurationHandlers } from "./utils/useApiConfigurationHandlers"

export interface EdenAiModelPickerProps {
	isPopup?: boolean
	currentMode: Mode
}

const EDENAI_MODELS_DOC_URL = "https://docs.edenai.co/reference/multimodal_chat_create"

const EdenAiModelPicker: React.FC<EdenAiModelPickerProps> = ({ isPopup, currentMode }) => {
	const { apiConfiguration, edenaiModels, setEdenaiModels } = useExtensionState()
	const { handleModeFieldsChange } = useApiConfigurationHandlers()
	const modeFields = getModeSpecificFields(apiConfiguration, currentMode)
	// In EU-only mode the global default model (openai/gpt-4o) is not EU-resident,
	// so it is excluded from the list and never used as a fallback.
	const isEuOnly = apiConfiguration?.edenaiBaseUrl === edenaiEuBaseUrl
	const [searchTerm, setSearchTerm] = useState(modeFields.edenaiModelId || (isEuOnly ? "" : edenaiDefaultModelId))
	const [isDropdownVisible, setIsDropdownVisible] = useState(false)
	const [selectedIndex, setSelectedIndex] = useState(-1)
	const dropdownRef = useRef<HTMLDivElement>(null)
	const itemRefs = useRef<(HTMLDivElement | null)[]>([])
	const dropdownListRef = useRef<HTMLDivElement>(null)

	const handleModelChange = (newModelId: string) => {
		// could be setting invalid model id/undefined info but validation will catch it
		handleModeFieldsChange(
			{
				edenaiModelId: {
					plan: "planModeEdenaiModelId",
					act: "actModeEdenaiModelId",
				},
				edenaiModelInfo: {
					plan: "planModeEdenaiModelInfo",
					act: "actModeEdenaiModelInfo",
				},
			},
			{
				edenaiModelId: newModelId,
				edenaiModelInfo: edenaiModels[newModelId],
			},
			currentMode,
		)
		setSearchTerm(newModelId)
	}

	const { selectedModelId, selectedModelInfo } = useMemo(() => {
		return normalizeApiConfiguration(apiConfiguration, currentMode)
	}, [apiConfiguration, currentMode])

	// Refetch whenever the base URL changes (e.g. toggling "Use EU models only"),
	// since the EU endpoint returns a different, EU-restricted model list. The global
	// default model is only injected when not in EU-only mode.
	useEffect(() => {
		ModelsServiceClient.refreshEdenAiModels(EmptyRequest.create({}))
			.then((response) => {
				setEdenaiModels({
					...(isEuOnly ? {} : { [edenaiDefaultModelId]: edenaiDefaultModelInfo }),
					...response.models,
				})
			})
			.catch((err) => {
				console.error("Failed to refresh Eden AI models:", err)
			})
	}, [isEuOnly, setEdenaiModels])

	// Reset the search box only when the EU-only toggle flips: turning EU on clears the
	// now-unavailable default, turning it off restores the default when no model is chosen.
	// Keyed on isEuOnly alone so that erasing/typing a model (which is stable on isEuOnly)
	// never overwrites the user's input.
	// biome-ignore lint/correctness/useExhaustiveDependencies: intentionally reacts only to the region toggle
	useEffect(() => {
		setSearchTerm(selectedModelId)
	}, [isEuOnly])

	useEffect(() => {
		const handleClickOutside = (event: MouseEvent) => {
			if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
				setIsDropdownVisible(false)
			}
		}

		document.addEventListener("mousedown", handleClickOutside)
		return () => {
			document.removeEventListener("mousedown", handleClickOutside)
		}
	}, [])

	const modelIds = useMemo(() => {
		return Object.keys(edenaiModels).sort((a, b) => a.localeCompare(b))
	}, [edenaiModels])

	const searchableItems = useMemo(() => {
		return modelIds.map((id) => ({
			id,
			html: id,
		}))
	}, [modelIds])

	const fuse = useMemo(() => {
		return new Fuse(searchableItems, {
			keys: ["html"], // highlight function will update this
			threshold: 0.6,
			shouldSort: true,
			isCaseSensitive: false,
			ignoreLocation: false,
			includeMatches: true,
			minMatchCharLength: 1,
		})
	}, [searchableItems])

	const modelSearchResults = useMemo(() => {
		const results: { id: string; html: string }[] = searchTerm
			? highlight(fuse.search(searchTerm), "model-item-highlight")
			: searchableItems
		return results
	}, [searchableItems, searchTerm, fuse])

	const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (!isDropdownVisible) {
			return
		}

		switch (event.key) {
			case "ArrowDown":
				event.preventDefault()
				setSelectedIndex((prev) => (prev < modelSearchResults.length - 1 ? prev + 1 : prev))
				break
			case "ArrowUp":
				event.preventDefault()
				setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev))
				break
			case "Enter":
				event.preventDefault()
				if (selectedIndex >= 0 && selectedIndex < modelSearchResults.length) {
					handleModelChange(modelSearchResults[selectedIndex].id)
					setIsDropdownVisible(false)
				}
				break
			case "Escape":
				setIsDropdownVisible(false)
				setSelectedIndex(-1)
				break
		}
	}

	const hasInfo = useMemo(() => {
		try {
			return modelIds.some((id) => id.toLowerCase() === searchTerm.toLowerCase())
		} catch {
			return false
		}
	}, [modelIds, searchTerm])

	useEffect(() => {
		setSelectedIndex(-1)
		if (dropdownListRef.current) {
			dropdownListRef.current.scrollTop = 0
		}
	}, [searchTerm])

	useEffect(() => {
		if (selectedIndex >= 0 && itemRefs.current[selectedIndex]) {
			itemRefs.current[selectedIndex]?.scrollIntoView({
				block: "nearest",
				behavior: "smooth",
			})
		}
	}, [selectedIndex])

	return (
		<div style={{ width: "100%" }}>
			<style>
				{`
				.model-item-highlight {
					background-color: var(--vscode-editor-findMatchHighlightBackground);
					color: inherit;
				}
				`}
			</style>
			<div style={{ display: "flex", flexDirection: "column" }}>
				<label htmlFor="model-search">
					<span style={{ fontWeight: 500 }}>Model</span>
				</label>
				<DropdownWrapper ref={dropdownRef}>
					<VSCodeTextField
						id="model-search"
						onFocus={() => setIsDropdownVisible(true)}
						onInput={(e) => {
							handleModelChange((e.target as HTMLInputElement)?.value?.toLowerCase())
							setIsDropdownVisible(true)
						}}
						onKeyDown={handleKeyDown}
						placeholder="Search and select a model..."
						role="combobox"
						style={{
							width: "100%",
							zIndex: EDENAI_MODEL_PICKER_Z_INDEX,
							position: "relative",
						}}
						value={searchTerm}>
						{searchTerm && (
							<div
								aria-label="Clear search"
								className="input-icon-button codicon codicon-close"
								onClick={() => {
									handleModelChange("")
									setIsDropdownVisible(true)
								}}
								slot="end"
								style={{
									display: "flex",
									justifyContent: "center",
									alignItems: "center",
									height: "100%",
								}}
							/>
						)}
					</VSCodeTextField>
					{isDropdownVisible && (
						<DropdownList ref={dropdownListRef} role="listbox">
							{modelSearchResults.map((item, index) => (
								<DropdownItem
									dangerouslySetInnerHTML={{
										__html: item.html,
									}}
									isSelected={index === selectedIndex}
									key={item.id}
									onClick={() => {
										handleModelChange(item.id)
										setIsDropdownVisible(false)
									}}
									onMouseEnter={() => setSelectedIndex(index)}
									ref={(el) => (itemRefs.current[index] = el)}
									role="option"
								/>
							))}
						</DropdownList>
					)}
				</DropdownWrapper>
			</div>

			{hasInfo ? (
				<ModelInfoView isPopup={isPopup} modelInfo={selectedModelInfo} selectedModelId={selectedModelId} />
			) : (
				<p
					style={{
						fontSize: "12px",
						marginTop: 0,
						color: "var(--vscode-descriptionForeground)",
					}}>
					<>
						The extension automatically fetches the latest list of models available on{" "}
						<VSCodeLink href={EDENAI_MODELS_DOC_URL} style={{ display: "inline", fontSize: "inherit" }}>
							Eden AI.
						</VSCodeLink>
					</>
				</p>
			)}
		</div>
	)
}

export default EdenAiModelPicker

// Dropdown

const DropdownWrapper = styled.div`
  position: relative;
  width: 100%;
`

export const EDENAI_MODEL_PICKER_Z_INDEX = 1_000

const DropdownList = styled.div`
  position: absolute;
  top: calc(100% - 3px);
  left: 0;
  width: calc(100% - 2px);
  max-height: 200px;
  overflow-y: auto;
  background-color: var(--vscode-dropdown-background);
  border: 1px solid var(--vscode-list-activeSelectionBackground);
  z-index: ${EDENAI_MODEL_PICKER_Z_INDEX - 1};
  border-bottom-left-radius: 3px;
  border-bottom-right-radius: 3px;
`

const DropdownItem = styled.div<{ isSelected: boolean }>`
  padding: 5px 10px;
  cursor: pointer;
  word-break: break-all;
  white-space: normal;

  background-color: ${({ isSelected }) => (isSelected ? "var(--vscode-list-activeSelectionBackground)" : "inherit")};

  &:hover {
    background-color: var(--vscode-list-activeSelectionBackground);
  }
`
