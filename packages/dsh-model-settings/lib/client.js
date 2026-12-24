window.__ModuleLoader__.load({
	id: "@apkawa/dsh-model-settings",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
		let react_jsx_runtime = require("react/jsx-runtime");
		let react = require("react");
		//#region src/client/reasoning-controller.ts
		/** The thinking levels dsh offers, in escalation order (mirrors the Host `efforts` module). */
		const THINKING_LEVELS = [
			"off",
			"minimal",
			"low",
			"medium",
			"high",
			"xhigh",
			"max"
		];
		/** The logical RPC channel this plugin owns on the connection transport. */
		const CHANNEL = "/model-settings";
		function messageOf(error) {
			return error instanceof Error ? error.message : String(error);
		}
		/**
		* One instance per section; created in `apply` (which supplies the store) and
		* passed to the slot entry. The store is injected so the controller's logic is
		* unit-testable without loading the client runtime barrel.
		*/
		var ReasoningSectionController = class {
			connection;
			store;
			/** Monotonic sequence over listing requests; a response applies only while its request is still the newest. */
			listingSeq = 0;
			constructor(connection, store) {
				this.connection = connection;
				this.store = store;
			}
			/** The face object the slot registration injects into the section. */
			inject() {
				return {
					hooks: { reasoningSection: this.store },
					loadRows: () => {
						this.loadRows();
					},
					save: (routeId, modelId, efforts, contextWindow, input) => this.save(routeId, modelId, efforts, contextWindow, input),
					refreshContextWindow: (routeId, modelId) => this.refreshContextWindow(routeId, modelId)
				};
			}
			async loadRows() {
				const seq = ++this.listingSeq;
				this.store.update((draft) => {
					draft.phase = "loading";
				});
				try {
					const rows = await this.call("listReasoningRows", {});
					if (seq !== this.listingSeq) return;
					this.store.update((draft) => {
						draft.phase = "ready";
						draft.rows = rows;
					});
				} catch (error) {
					if (seq !== this.listingSeq) return;
					this.store.update((draft) => {
						draft.phase = "error";
						draft.error = messageOf(error);
						draft.rows = [];
					});
				}
			}
			/**
			* Re-list for an external invalidation (a settings change outside this section):
			* no loading phase, the last listing is kept on failure, and the method never
			* throws — a background refresh must never clobber a working list. A stale
			* response is dropped by the shared sequence so an old listing cannot land
			* over a newer one.
			*/
			async refreshRows() {
				const seq = ++this.listingSeq;
				try {
					const rows = await this.call("listReasoningRows", {});
					if (seq !== this.listingSeq) return;
					this.store.update((draft) => {
						draft.phase = "ready";
						draft.rows = rows;
					});
				} catch {
					if (seq !== this.listingSeq) return;
					this.store.update((draft) => {
						if (draft.phase !== "loading") return;
						draft.phase = "ready";
					});
				}
			}
			async save(routeId, modelId, efforts, contextWindow, input) {
				const payload = {
					routeId,
					modelId
				};
				if (efforts !== void 0) payload.efforts = efforts;
				if (contextWindow !== void 0) payload.contextWindow = contextWindow;
				if (input !== void 0) payload.input = input;
				try {
					await this.call("saveModel", payload);
					await this.loadRows();
				} catch (error) {
					throw error instanceof Error ? error : new Error(messageOf(error));
				}
			}
			async refreshContextWindow(routeId, modelId) {
				try {
					await this.call("refreshContextWindow", {
						routeId,
						modelId
					});
					await this.loadRows();
				} catch (error) {
					throw error instanceof Error ? error : new Error(messageOf(error));
				}
			}
			/** One unary call over the plugin-owned channel, unwrapping the RPC result. */
			async call(endpoint, payload) {
				const result = await this.connection.rpc.call(CHANNEL, endpoint, payload);
				if (!result.ok) throw new Error(result.error.message);
				return result.value;
			}
		};
		//#endregion
		//#region src/client/efforts-editor.ts
		/**
		* Pure logic for the reasoning section's per-model editor. It converts between
		* the stored mapping (`reasoningEfforts`) and the editor's per-level drafts, and
		* validates a draft before it is sent — mirroring the Host `efforts` rules so the
		* user gets immediate feedback without a round-trip. No React, no runtime imports
		* beyond the level list: unit-testable in node.
		*/
		/**
		* Initialize the editor drafts from a stored mapping. A level present in the
		* mapping is offered with its stored wire value; one absent from it is unoffered
		* but pre-filled with the level name — the wire value that usually matches — so
		* checking it on is immediately valid instead of tripping "non-empty wire value".
		*/
		function draftsFromEfforts(efforts) {
			const drafts = {};
			for (const level of THINKING_LEVELS) {
				const value = efforts?.[level];
				drafts[level] = value !== void 0 ? {
					offered: true,
					wire: value === null ? "" : String(value)
				} : {
					offered: false,
					wire: level
				};
			}
			return drafts;
		}
		/** True when the user changed anything in the level editor versus what is stored. */
		function draftsDirty(drafts, stored) {
			const base = draftsFromEfforts(stored);
			return THINKING_LEVELS.some((level) => {
				const draft = drafts[level] ?? {
					offered: false,
					wire: ""
				};
				const stored_ = base[level] ?? {
					offered: false,
					wire: ""
				};
				return draft.offered !== stored_.offered || draft.wire !== stored_.wire;
			});
		}
		/** Build the mapping to save from the drafts: only offered levels; `off` → null. */
		function effortsFromDrafts(drafts) {
			const efforts = {};
			for (const level of THINKING_LEVELS) {
				const draft = drafts[level];
				if (draft === void 0 || !draft.offered) continue;
				efforts[level] = level === "off" ? null : draft.wire;
			}
			return efforts;
		}
		/**
		* Validate a mapping against the Host rules before sending: at least one non-off
		* level must be offered, and an offered non-off level needs a non-empty wire value.
		* Returns human-readable errors (empty when valid).
		*/
		function validateEffortsClient(efforts) {
			const errors = [];
			let nonOff = false;
			for (const level of THINKING_LEVELS) {
				if (!(level in efforts)) continue;
				if (level !== "off") nonOff = true;
				const value = efforts[level];
				if (value === null && level !== "off") errors.push(`"${level}" may only be null for "off"`);
				else if (typeof value === "string" && value.length === 0) errors.push(`"${level}" needs a non-empty wire value`);
			}
			if (!nonOff) errors.push("offer at least one thinking level beyond \"off\"");
			return errors;
		}
		//#endregion
		//#region src/client/context-format.ts
		/**
		* Field text ↔ token-count conversion for the context-window field, mirroring
		* dsh Models editor capacity notation: a user reads 64000 as `64K` and may type
		* `120K` instead of counting zeroes. The stored value stays a plain integer
		* token count.
		*/
		/** Accepted spellings: a decimal count with an optional K/M suffix, Latin or Cyrillic (Russian keyboard). */
		const CAPACITY_PATTERN = /^(\d+(?:\.\d+)?)([kKmMкКмМ])?$/;
		/** Decimal suffix scales — `1M` is 1000K, matching how model capacities are quoted. */
		const CAPACITY_SCALE = {
			k: 1e3,
			m: 1e6,
			к: 1e3,
			м: 1e6
		};
		/**
		* Read a typed context window so a user can write `256K` or `1M`.
		* @param text - raw field text.
		* @returns the count; `undefined` when blank (unchanged), `NaN` when unreadable.
		*/
		function parseContextWindow(text) {
			const trimmed = text.trim();
			if (trimmed.length === 0) return void 0;
			const match = CAPACITY_PATTERN.exec(trimmed);
			if (match === null) return NaN;
			const suffix = match[2]?.toLowerCase();
			const scale = suffix !== void 0 ? CAPACITY_SCALE[suffix] ?? 1 : 1;
			const scaled = Number(match[1]) * scale;
			const rounded = Math.round(scaled);
			return Math.abs(scaled - rounded) < 1e-6 ? rounded : scaled;
		}
		/**
		* Spell a stored count in the shortest form that survives a round trip through
		* {@link parseContextWindow}; counts that are not a whole number of thousands
		* stay written out.
		* @param value - stored context window.
		* @returns the field text.
		*/
		function formatContextWindow(value) {
			if (!Number.isInteger(value) || value <= 0) return String(value);
			if (value % 1e6 === 0) return `${String(value / 1e6)}M`;
			if (value % 1e3 === 0) return `${String(value / 1e3)}K`;
			return String(value);
		}
		//#endregion
		//#region src/client/vision-input.ts
		/**
		* The vision checkbox's draft logic (browser half): the checkbox state is a
		* boolean over the model's stored `input` list, and a save writes one of two
		* canonical lists. Keeping the spellings here (rather than in the component)
		* makes them unit-testable without a DOM and guarantees the host's
		* `text`-always-present invariant at the source.
		*/
		/** The modalities a vision-capable model carries; `text` is always present (mirrors the Host autofill spelling). */
		const VISION_INPUT = ["text", "image"];
		/** The explicit text-only spelling: written on uncheck so the key is never absent. */
		const TEXT_INPUT = ["text"];
		/** True when the stored list declares image input; an absent or empty list is not vision-capable. */
		function hasVisionInput(input) {
			if (input === void 0) return false;
			return input.includes("image");
		}
		/** The modality list to write for the checkbox state: vision → `[text, image]`, uncheck → `[text]`. */
		function inputForVision(vision) {
			return vision ? [...VISION_INPUT] : [...TEXT_INPUT];
		}
		//#endregion
		//#region \0dsh-css:/home/apkawa/code/dsh-model-settings/packages/dsh-model-settings/src/client/reasoning-section.module.css.mjs
		const css = ".qLcawW_section{max-width:720px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:12px;display:flex}.qLcawW_stateText{color:var(--dsw-alias-label-tertiary);margin:0;font-size:14px;line-height:22px}.qLcawW_rowCard{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;flex-direction:column;gap:12px;padding:12px 14px;display:flex}.qLcawW_rowHead{align-items:center;gap:8px;display:flex}.qLcawW_rowName{color:var(--dsw-alias-label-primary);font-size:14px;font-weight:500;line-height:22px}.qLcawW_rowTag{border:1px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary);border-radius:4px;flex:none;padding:1px 6px;font-size:11px;line-height:16px}.qLcawW_models,.qLcawW_modelRow{flex-direction:column;gap:8px;display:flex}.qLcawW_modelHead{align-items:center;gap:8px;display:flex}.qLcawW_modelName{min-width:0;color:var(--dsw-alias-label-primary);text-overflow:ellipsis;white-space:nowrap;flex:1;font-size:14px;font-weight:500;line-height:22px;overflow:hidden}.qLcawW_ctxRow{align-items:center;gap:8px;display:flex}.qLcawW_ctxLabel{color:var(--dsw-alias-label-secondary);flex:none;font-size:12px;line-height:18px}.qLcawW_ctxInput{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);width:120px;height:32px;color:var(--dsw-alias-label-primary);font:inherit;border-radius:8px;flex:none;padding:0 10px;font-size:14px;line-height:22px}.qLcawW_ctxInput::placeholder{color:var(--dsw-alias-label-tertiary)}.qLcawW_visionRow{color:var(--dsw-alias-label-primary);align-items:center;gap:8px;font-size:12px;line-height:18px;display:flex}.qLcawW_visionRow input[type=checkbox]{accent-color:var(--dsw-alias-brand-primary)}.qLcawW_visionName{color:var(--dsw-alias-label-secondary)}.qLcawW_saveButton,.qLcawW_secondaryButton{box-sizing:border-box;cursor:pointer;font:inherit;border:none;justify-content:center;align-items:center;gap:4px;display:inline-flex}.qLcawW_saveButton{background:var(--dsw-alias-button-primary-fill);height:36px;color:var(--dsw-alias-label-primary-foreground);border-radius:18px;padding:0 14px;font-size:14px;line-height:22px}.qLcawW_saveButton:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}.qLcawW_secondaryButton{border:1px solid var(--dsw-alias-border-l2);height:28px;color:var(--dsw-alias-label-primary);background:0 0;border-radius:14px;padding:0 10px;font-size:12px;line-height:18px}.qLcawW_secondaryButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.qLcawW_saveButton:disabled,.qLcawW_secondaryButton:disabled{opacity:.4;cursor:default}.qLcawW_ctxInput:focus-visible,.qLcawW_visionRow input[type=checkbox]:focus-visible,.qLcawW_wireInput:focus-visible,.qLcawW_saveButton:focus-visible,.qLcawW_secondaryButton:focus-visible,.qLcawW_accordionSummary:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-border-l3);outline:none}.qLcawW_accordionSummary{cursor:pointer;user-select:none;color:var(--dsw-alias-label-secondary);align-items:center;gap:6px;font-size:12px;line-height:18px;list-style:none;display:flex}.qLcawW_accordionSummary::-webkit-details-marker{display:none}.qLcawW_accordionSummary:hover{color:var(--dsw-alias-label-primary)}.qLcawW_accordionSummary:before{content:\"\";border-bottom:1.5px solid;border-right:1.5px solid;flex:none;width:5px;height:5px;transition:transform .12s;transform:rotate(-45deg)translate(-1px,-1px)}details[open]>.qLcawW_accordionSummary:before{transform:rotate(45deg)translate(-1px,-1px)}.qLcawW_levelRows{flex-direction:column;gap:6px;margin-top:8px;display:flex}.qLcawW_levelRow{color:var(--dsw-alias-label-primary);align-items:center;gap:8px;font-size:12px;line-height:18px;display:flex}.qLcawW_levelRow input[type=checkbox]{accent-color:var(--dsw-alias-brand-primary)}.qLcawW_levelName{width:72px;color:var(--dsw-alias-label-secondary);flex:none}.qLcawW_wireInput{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);min-width:0;height:32px;color:var(--dsw-alias-label-primary);font:inherit;border-radius:8px;flex:1;padding:0 10px;font-size:14px;line-height:22px}.qLcawW_wireInput:disabled{opacity:.4;cursor:default}.qLcawW_errorNotice{color:var(--dsw-alias-state-error-primary);margin:0;font-size:12px;line-height:18px}@media (prefers-reduced-motion:reduce){.qLcawW_accordionSummary:before{transition:none}}";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"@apkawa/dsh-model-settings/reasoning-section.module.css\"]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@apkawa/dsh-model-settings";
			tag.dataset.pluginCss = "@apkawa/dsh-model-settings/reasoning-section.module.css";
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var reasoning_section_module_css_default = {
			"visionRow": "qLcawW_visionRow",
			"modelHead": "qLcawW_modelHead",
			"secondaryButton": "qLcawW_secondaryButton",
			"wireInput": "qLcawW_wireInput",
			"levelRows": "qLcawW_levelRows",
			"stateText": "qLcawW_stateText",
			"ctxInput": "qLcawW_ctxInput",
			"accordionSummary": "qLcawW_accordionSummary",
			"rowName": "qLcawW_rowName",
			"ctxRow": "qLcawW_ctxRow",
			"rowTag": "qLcawW_rowTag",
			"modelName": "qLcawW_modelName",
			"rowCard": "qLcawW_rowCard",
			"levelName": "qLcawW_levelName",
			"visionName": "qLcawW_visionName",
			"saveButton": "qLcawW_saveButton",
			"modelRow": "qLcawW_modelRow",
			"errorNotice": "qLcawW_errorNotice",
			"rowHead": "qLcawW_rowHead",
			"ctxLabel": "qLcawW_ctxLabel",
			"models": "qLcawW_models",
			"levelRow": "qLcawW_levelRow",
			"section": "qLcawW_section"
		};
		//#endregion
		//#region src/client/ReasoningSection.tsx
		/**
		* The reasoning settings section (browser half): lists each OpenAI-compatible
		* route's models as a card. Every model row carries its context-window field, a
		* vision-input checkbox, a refresh control (re-read from the live llama.cpp
		* listing) and one Save that commits the context window, the input, and the
		* per-level thinking mapping together; the level editor folds behind a collapsed
		* <details> accordion. The component holds no settings or RPC logic of its own —
		* it drafts locally and posts through the controller face.
		*/
		/** Group the flat rows by their route, preserving first-seen order. */
		function groupByRoute(rows) {
			const order = [];
			const byRoute = /* @__PURE__ */ new Map();
			for (const row of rows) {
				const bucket = byRoute.get(row.routeId);
				if (bucket === void 0) {
					order.push(row.routeId);
					byRoute.set(row.routeId, [row]);
				} else bucket.push(row);
			}
			return order.map((routeId) => ({
				routeId,
				rows: byRoute.get(routeId)
			}));
		}
		function ReasoningSection(props) {
			const state = props.useReasoningSection((snapshot) => snapshot);
			if (state.phase === "loading") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: reasoning_section_module_css_default.stateText,
				children: "Loading models…"
			});
			if (state.phase === "error") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: reasoning_section_module_css_default.section,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: reasoning_section_module_css_default.errorNotice,
					role: "alert",
					children: state.error ?? "Failed to load models."
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: reasoning_section_module_css_default.secondaryButton,
					onClick: () => props.loadRows(),
					children: "Retry"
				})]
			});
			if (state.rows.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: reasoning_section_module_css_default.stateText,
				children: "No OpenAI-compatible routes configured."
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: reasoning_section_module_css_default.section,
				children: groupByRoute(state.rows).map((group) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
					className: reasoning_section_module_css_default.rowCard,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
						className: reasoning_section_module_css_default.rowHead,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: reasoning_section_module_css_default.rowName,
							children: group.routeId
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: reasoning_section_module_css_default.rowTag,
							children: group.rows.length === 1 ? "1 model" : `${group.rows.length} models`
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: reasoning_section_module_css_default.models,
						children: group.rows.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ModelRow, {
							row,
							save: props.save,
							refreshContextWindow: props.refreshContextWindow
						}, row.modelId))
					})]
				}, group.routeId))
			});
		}
		/** One model's row: name + ctx field + refresh/Save, and the level editor folded behind an accordion. */
		function ModelRow({ row, save, refreshContextWindow }) {
			const [drafts, setDrafts] = (0, react.useState)(() => draftsFromEfforts(row.efforts));
			const [ctxDraft, setCtxDraft] = (0, react.useState)(() => row.contextWindow === void 0 ? "" : formatContextWindow(row.contextWindow));
			const [error, setError] = (0, react.useState)(void 0);
			const [saving, setSaving] = (0, react.useState)(false);
			const [refreshing, setRefreshing] = (0, react.useState)(false);
			const ctxFocused = (0, react.useRef)(false);
			const levelsDirty = (0, react.useRef)(false);
			const [vision, setVision] = (0, react.useState)(() => hasVisionInput(row.input));
			const visionDirty = (0, react.useRef)(false);
			(0, react.useEffect)(() => {
				if (ctxFocused.current) return;
				setCtxDraft(row.contextWindow === void 0 ? "" : formatContextWindow(row.contextWindow));
			}, [row.contextWindow]);
			(0, react.useEffect)(() => {
				if (levelsDirty.current) return;
				setDrafts(draftsFromEfforts(row.efforts));
			}, [row.efforts]);
			(0, react.useEffect)(() => {
				if (visionDirty.current) return;
				setVision(hasVisionInput(row.input));
			}, [row.input]);
			/** Read one level's draft (all seven are always present after init). */
			function draftFor(level) {
				return drafts[level] ?? {
					offered: false,
					wire: ""
				};
			}
			function updateLevel(level, fn) {
				levelsDirty.current = true;
				setDrafts((prev) => ({
					...prev,
					[level]: fn(draftFor(level))
				}));
			}
			function toggle(level) {
				updateLevel(level, (d) => ({
					...d,
					offered: !d.offered
				}));
			}
			function setWire(level, wire) {
				updateLevel(level, (d) => ({
					...d,
					wire
				}));
			}
			async function onSave() {
				const offered = effortsFromDrafts(drafts);
				const hasLevels = Object.keys(offered).length > 0;
				if (hasLevels) {
					const errors = validateEffortsClient(offered);
					if (errors.length > 0) {
						setError(errors.join("; "));
						return;
					}
				}
				const effortsPart = draftsDirty(drafts, row.efforts) ? hasLevels ? offered : {} : void 0;
				let contextWindow;
				const parsed = parseContextWindow(ctxDraft);
				if (parsed !== void 0 && parsed !== row.contextWindow) {
					if (!Number.isInteger(parsed) || parsed <= 0) {
						setError("Context window must be a positive integer, e.g. 120K");
						return;
					}
					contextWindow = parsed;
				} else if (ctxDraft === "" && row.contextWindow !== void 0) contextWindow = null;
				const inputPart = vision !== hasVisionInput(row.input) ? inputForVision(vision) : void 0;
				setError(void 0);
				setSaving(true);
				try {
					await save(row.routeId, row.modelId, effortsPart, contextWindow, inputPart);
					if (effortsPart !== void 0 || !draftsDirty(drafts, row.efforts)) levelsDirty.current = false;
					if (inputPart !== void 0 || vision === hasVisionInput(row.input)) visionDirty.current = false;
				} catch (e) {
					setError(e instanceof Error ? e.message : String(e));
				} finally {
					setSaving(false);
				}
			}
			async function onRefresh() {
				setError(void 0);
				setRefreshing(true);
				try {
					await refreshContextWindow(row.routeId, row.modelId);
				} catch (e) {
					setError(e instanceof Error ? e.message : String(e));
				} finally {
					setRefreshing(false);
				}
			}
			const parsedCtx = parseContextWindow(ctxDraft);
			const ctxWriting = parsedCtx !== void 0 && parsedCtx !== row.contextWindow;
			const ctxClearing = ctxDraft === "" && row.contextWindow !== void 0;
			const visionWriting = vision !== hasVisionInput(row.input);
			const canSave = draftsDirty(drafts, row.efforts) || ctxWriting || ctxClearing || visionWriting;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: reasoning_section_module_css_default.modelRow,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: reasoning_section_module_css_default.modelHead,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: reasoning_section_module_css_default.modelName,
								title: row.modelId,
								children: row.modelId
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: reasoning_section_module_css_default.secondaryButton,
								disabled: saving || refreshing,
								onClick: () => void onRefresh(),
								children: refreshing ? "Refreshing…" : "Refresh"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: reasoning_section_module_css_default.saveButton,
								disabled: saving || refreshing || !canSave,
								onClick: () => void onSave(),
								children: saving ? "Saving…" : "Save"
							})
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: reasoning_section_module_css_default.ctxRow,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: reasoning_section_module_css_default.ctxLabel,
							children: "Context window"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "text",
							inputMode: "numeric",
							className: reasoning_section_module_css_default.ctxInput,
							value: ctxDraft,
							placeholder: "unset",
							onFocus: () => {
								ctxFocused.current = true;
							},
							onBlur: () => {
								ctxFocused.current = false;
							},
							onChange: (e) => setCtxDraft(e.target.value)
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: reasoning_section_module_css_default.visionRow,
						title: "Checked, the model is saved with input [text, image]; unchecked, with the explicit text-only [text]",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: vision,
							onChange: (e) => {
								visionDirty.current = true;
								setVision(e.target.checked);
							}
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: reasoning_section_module_css_default.visionName,
							children: "Vision"
						})]
					}),
					error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: reasoning_section_module_css_default.errorNotice,
						role: "alert",
						children: error
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("details", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("summary", {
						className: reasoning_section_module_css_default.accordionSummary,
						children: "Reasoning"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: reasoning_section_module_css_default.levelRows,
						children: THINKING_LEVELS.map((level) => {
							const draft = draftFor(level);
							return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
								className: reasoning_section_module_css_default.levelRow,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										type: "checkbox",
										checked: draft.offered,
										onChange: () => toggle(level)
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: reasoning_section_module_css_default.levelName,
										children: level
									}),
									level !== "off" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										type: "text",
										className: reasoning_section_module_css_default.wireInput,
										value: draft.wire,
										disabled: !draft.offered,
										onChange: (e) => setWire(level, e.target.value)
									})
								]
							}, level);
						})
					})] })
				]
			});
		}
		//#endregion
		//#region src/client/EffortButton.tsx
		/**
		* The composer effort button (browser half): a quick-access control in
		* `conversation.input.right` (just left of the model seat) that switches the
		* current model's reasoning effort without opening the full ModelSelect menu.
		* It reads the session's shared model directory through the inject `hooks`
		* compartment (bound to `useDirectory`) and submits through it, so host stays
		* the single fact source — no subscription machinery in this component.
		*/
		//#endregion
		//#region src/client/index.ts
		/** The settings namespace this plugin owns; the card's slot key. */
		const NS = "model-settings";
		/** Required services (cordis fiber inject). */
		const inject = [
			"slots",
			"connection",
			"remote"
		];
		/**
		* Register the reasoning section + composer effort button (v2) and, when enabled,
		* the v1 card.
		* @param ctx - the browser plugin context.
		*/
		function apply(ctx) {
			const reasoningController = new ReasoningSectionController(ctx.get("connection"), (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
				phase: "loading",
				rows: []
			}));
			reasoningController.loadRows();
			ctx.slots.inject("settings.section", () => ctx.slots.register({
				name: "settings.section",
				id: NS,
				order: 15,
				label: "Model settings",
				inject: () => reasoningController.inject()
			}, ReasoningSection));
			const remote = ctx.get("remote");
			ctx.effect(() => remote.$on("settings/document-updated", (ns) => {
				if (ns !== "llm-pi-ai") return;
				reasoningController.refreshRows();
			}), "model-settings: external model refresh");
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
