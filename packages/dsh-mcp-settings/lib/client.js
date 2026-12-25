window.__ModuleLoader__.load({
	id: "@apkawa/dsh-mcp-settings",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let _deepseek_ai_dsh_client_store = require("@deepseek-ai/dsh-client-store");
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region src/client/form.ts
		/**
		* Pure form logic for the MCP settings section (browser half): the transport →
		* visible field mapping, the args textarea parse/serialize, the store's name
		* rule, and the RPC carrier unwrap. No React and no dsh imports — unit-tested
		* on its own (tests/unit/client/form.test.ts). The config shapes and the
		* carrier shapes are spelled here rather than imported: a client package must
		* not depend on the Host half (client bundle purity), mirroring how the
		* model-settings client spells its channel and row shapes.
		*/
		/** The transports the host store accepts, in select order. */
		const TRANSPORTS = ["stdio", "streamable-http"];
		function fieldsFor(transport) {
			if (transport === "stdio") return {
				command: true,
				args: true,
				url: false
			};
			return {
				command: false,
				args: false,
				url: true
			};
		}
		/** One arg per line; blank and whitespace-only lines are dropped, each line trimmed. */
		function parseArgs(text) {
			return text.split("\n").map((line) => line.trim()).filter((line) => line !== "");
		}
		/** One arg per line (round-trips parseArgs for clean args). */
		function serializeArgs(args) {
			return args.join("\n");
		}
		/** The host store's name rule; the form validates with it before any RPC. */
		const SERVER_NAME_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
		function isValidServerName(serverName) {
			return SERVER_NAME_PATTERN.test(serverName);
		}
		/** The typed carrier failure the unwrap throws: code plus message, for inline display. */
		var McpSettingsError = class extends Error {
			code;
			constructor(message, code) {
				super(message);
				this.name = "McpSettingsError";
				this.code = code;
			}
		};
		/**
		* Unwrap the carrier: the value on ok, a typed code+message error on failure.
		* The parameter is the carrier-neutral result shape (`code: string` on the
		* wire); the Host validates codes against the closed union above, so the cast
		* back to `McpErrorCode` is safe by both sides' agreement.
		*/
		function unwrap(result) {
			if (result.ok) return result.value;
			throw new McpSettingsError(result.error.message, result.error.code);
		}
		//#endregion
		//#region src/client/face.ts
		/** The logical RPC channel the Host half serves (spelled, not imported: no Host dependency). */
		const CHANNEL = "/mcp-settings";
		function createMcpFace(connection, store) {
			/** One unary call over the plugin-owned channel, unwrapping the carrier. */
			async function call(endpoint, payload) {
				return unwrap(await connection.rpc.call(CHANNEL, endpoint, payload));
			}
			/** Re-list the servers; a failure lands in the section's error phase. */
			async function list() {
				store.update((draft) => {
					draft.phase = "loading";
				});
				try {
					const servers = await call("list", {});
					store.update((draft) => {
						draft.phase = "ready";
						draft.servers = servers;
					});
				} catch (error) {
					store.update((draft) => {
						draft.phase = "error";
						draft.error = messageOf(error);
						draft.servers = [];
					});
				}
			}
			/** One mutation, then the re-list that shows its effect. */
			async function mutate(endpoint, payload) {
				await call(endpoint, payload);
				await list();
			}
			return {
				hooks: { mcpSection: store },
				load: () => {
					list();
				},
				add: (server) => mutate("add", server),
				update: (serverName, config) => mutate("update", {
					serverName,
					...config
				}),
				remove: (serverName) => mutate("remove", { serverName }),
				toggle: (serverName, enabled) => mutate("toggle", {
					serverName,
					enabled
				})
			};
		}
		function messageOf(error) {
			return error instanceof Error ? error.message : String(error);
		}
		//#endregion
		//#region \0dsh-css:/home/apkawa/code/dsh-model-settings/packages/dsh-mcp-settings/src/client/mcp-section.module.css.mjs
		const css$1 = ".TH5Rfq_section{max-width:720px;color:var(--dsw-alias-label-primary);flex-direction:column;gap:12px;display:flex}.TH5Rfq_stateText{color:var(--dsw-alias-label-tertiary);margin:0;font-size:14px;line-height:22px}.TH5Rfq_rowCard{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;flex-direction:column;gap:8px;padding:12px 14px;display:flex}.TH5Rfq_rowHead{align-items:center;gap:8px;display:flex}.TH5Rfq_rowName{min-width:0;color:var(--dsw-alias-label-primary);text-overflow:ellipsis;white-space:nowrap;flex:1;font-size:14px;font-weight:500;line-height:22px;overflow:hidden}.TH5Rfq_rowTag{border:1px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary);border-radius:4px;flex:none;padding:1px 6px;font-size:11px;line-height:16px}.TH5Rfq_detail{font-family:var(--ds-font-family-code);color:var(--dsw-alias-label-secondary);text-overflow:ellipsis;white-space:nowrap;margin:0;font-size:12px;line-height:18px;overflow:hidden}.TH5Rfq_rowActions{flex:none;align-items:center;gap:4px;display:flex}.TH5Rfq_enabledRow{color:var(--dsw-alias-label-primary);flex:none;align-items:center;gap:8px;font-size:12px;line-height:18px;display:flex}.TH5Rfq_enabledRow input[type=checkbox]{accent-color:var(--dsw-alias-brand-primary)}.TH5Rfq_enabledName{color:var(--dsw-alias-label-secondary)}.TH5Rfq_fieldRow{align-items:center;gap:8px;display:flex}.TH5Rfq_fieldStack{flex-direction:column;gap:4px;display:flex}.TH5Rfq_fieldLabel{width:72px;color:var(--dsw-alias-label-secondary);flex:none;font-size:12px;line-height:18px}.TH5Rfq_textInput{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);min-width:0;height:32px;color:var(--dsw-alias-label-primary);font:inherit;border-radius:8px;flex:1;padding:0 10px;font-size:14px;line-height:22px}.TH5Rfq_textInput::placeholder{color:var(--dsw-alias-label-tertiary)}.TH5Rfq_textInput:disabled{opacity:.4;cursor:default}.TH5Rfq_argsInput{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);width:100%;color:var(--dsw-alias-label-primary);font-family:var(--ds-font-family-code);resize:vertical;border-radius:8px;padding:6px 10px;font-size:12px;line-height:18px}.TH5Rfq_argsInput::placeholder{color:var(--dsw-alias-label-tertiary)}.TH5Rfq_argsInput:disabled{opacity:.4;cursor:default}.TH5Rfq_hint{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:18px}.TH5Rfq_formActions{align-items:center;gap:8px;display:flex}.TH5Rfq_addButton{align-self:flex-end}.TH5Rfq_saveButton,.TH5Rfq_secondaryButton{box-sizing:border-box;cursor:pointer;font:inherit;border:none;justify-content:center;align-items:center;gap:4px;display:inline-flex}.TH5Rfq_saveButton{background:var(--dsw-alias-button-primary-fill);height:36px;color:var(--dsw-alias-label-primary-foreground);border-radius:18px;padding:0 14px;font-size:14px;line-height:22px}.TH5Rfq_saveButton:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}.TH5Rfq_secondaryButton{border:1px solid var(--dsw-alias-border-l2);height:28px;color:var(--dsw-alias-label-primary);background:0 0;border-radius:14px;padding:0 10px;font-size:12px;line-height:18px}.TH5Rfq_secondaryButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.TH5Rfq_saveButton:disabled,.TH5Rfq_secondaryButton:disabled{opacity:.4;cursor:default}.TH5Rfq_textInput:focus-visible,.TH5Rfq_argsInput:focus-visible,.TH5Rfq_enabledRow input[type=checkbox]:focus-visible,.TH5Rfq_saveButton:focus-visible,.TH5Rfq_secondaryButton:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-border-l3);outline:none}.TH5Rfq_errorNotice{color:var(--dsw-alias-state-error-primary);margin:0;font-size:12px;line-height:18px}";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"@apkawa/dsh-mcp-settings/mcp-section.module.css\"]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@apkawa/dsh-mcp-settings";
			tag.dataset.pluginCss = "@apkawa/dsh-mcp-settings/mcp-section.module.css";
			tag.textContent = css$1;
			document.head.appendChild(tag);
		}
		var mcp_section_module_css_default = {
			"textInput": "TH5Rfq_textInput",
			"stateText": "TH5Rfq_stateText",
			"fieldStack": "TH5Rfq_fieldStack",
			"fieldRow": "TH5Rfq_fieldRow",
			"hint": "TH5Rfq_hint",
			"saveButton": "TH5Rfq_saveButton",
			"formActions": "TH5Rfq_formActions",
			"enabledName": "TH5Rfq_enabledName",
			"fieldLabel": "TH5Rfq_fieldLabel",
			"argsInput": "TH5Rfq_argsInput",
			"enabledRow": "TH5Rfq_enabledRow",
			"rowCard": "TH5Rfq_rowCard",
			"rowHead": "TH5Rfq_rowHead",
			"section": "TH5Rfq_section",
			"errorNotice": "TH5Rfq_errorNotice",
			"rowName": "TH5Rfq_rowName",
			"secondaryButton": "TH5Rfq_secondaryButton",
			"rowTag": "TH5Rfq_rowTag",
			"detail": "TH5Rfq_detail",
			"rowActions": "TH5Rfq_rowActions",
			"addButton": "TH5Rfq_addButton"
		};
		//#endregion
		//#region src/client/McpSection.tsx
		/**
		* The MCP settings section (browser half): lists configured MCP servers as
		* cards (name, transport badge, enabled checkbox, edit/remove) and carries one
		* add/edit form whose transport select switches the visible fields. The
		* component holds drafts and renders the snapshot store only — every RPC goes
		* through the injected face (built in face.ts over the connection carrier);
		* carrier failures surface inline as code + message, never alerts.
		*/
		function McpSection(props) {
			const state = props.useMcpSection((snapshot) => snapshot);
			const [draft, setDraft] = (0, react.useState)(void 0);
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(void 0);
			if (state.phase === "loading") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: mcp_section_module_css_default.stateText,
				children: "Loading MCP servers…"
			});
			if (state.phase === "error") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-testid": "mcp-section",
				className: mcp_section_module_css_default.section,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: mcp_section_module_css_default.errorNotice,
					role: "alert",
					children: state.error ?? "Failed to load MCP servers."
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: mcp_section_module_css_default.secondaryButton,
					onClick: () => props.load(),
					children: "Retry"
				})]
			});
			function openAdd() {
				setDraft({
					serverName: "",
					transport: "stdio",
					command: "",
					argsText: "",
					url: "",
					enabled: true,
					original: void 0
				});
				setError(void 0);
			}
			function openEdit(server) {
				setDraft({
					serverName: server.serverName,
					transport: server.transport,
					command: server.transport === "stdio" ? server.command : "",
					argsText: server.transport === "stdio" ? serializeArgs(server.args) : "",
					url: server.transport === "streamable-http" ? server.url : "",
					enabled: server.enabled,
					original: server
				});
				setError(void 0);
			}
			async function onSave() {
				if (draft === void 0) return;
				if (!isValidServerName(draft.serverName)) {
					setError("Server name must be 1-32 letters, digits, \"_\" or \"-\"");
					return;
				}
				const fields = fieldsFor(draft.transport);
				if (fields.command && draft.command.trim() === "") {
					setError("Command is required");
					return;
				}
				if (fields.url && draft.url.trim() === "") {
					setError("URL is required");
					return;
				}
				const config = draft.transport === "stdio" ? {
					transport: "stdio",
					command: draft.command.trim(),
					args: parseArgs(draft.argsText)
				} : {
					transport: "streamable-http",
					url: draft.url.trim()
				};
				setError(void 0);
				setBusy(true);
				try {
					const original = draft.original;
					if (original === void 0) {
						const server = draft.transport === "stdio" ? {
							serverName: draft.serverName,
							transport: "stdio",
							command: draft.command.trim(),
							args: parseArgs(draft.argsText)
						} : {
							serverName: draft.serverName,
							transport: "streamable-http",
							url: draft.url.trim()
						};
						await props.add(server);
						if (!draft.enabled) await props.toggle(draft.serverName, false);
					} else {
						await props.update(original.serverName, config);
						if (draft.enabled !== original.enabled) await props.toggle(original.serverName, draft.enabled);
					}
					setDraft(void 0);
				} catch (e) {
					setError(errorText(e));
				} finally {
					setBusy(false);
				}
			}
			async function onToggle(server, enabled) {
				setError(void 0);
				try {
					await props.toggle(server.serverName, enabled);
				} catch (e) {
					setError(errorText(e));
				}
			}
			async function onRemove(serverName) {
				setError(void 0);
				setBusy(true);
				try {
					await props.remove(serverName);
					if (draft?.serverName === serverName) setDraft(void 0);
				} catch (e) {
					setError(errorText(e));
				} finally {
					setBusy(false);
				}
			}
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-testid": "mcp-section",
				className: mcp_section_module_css_default.section,
				children: [
					error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: mcp_section_module_css_default.errorNotice,
						role: "alert",
						children: error
					}),
					draft !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ServerForm, {
						draft,
						busy,
						onChange: setDraft,
						onSave: () => void onSave(),
						onCancel: () => setDraft(void 0),
						onRemove: (serverName) => void onRemove(serverName)
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						"data-testid": "mcp-add",
						className: `${mcp_section_module_css_default.secondaryButton} ${mcp_section_module_css_default.addButton}`,
						disabled: busy,
						onClick: openAdd,
						children: "Add server"
					}),
					state.servers.length === 0 && draft === void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: mcp_section_module_css_default.stateText,
						children: "No MCP servers configured."
					}),
					state.servers.map((server) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(ServerRow, {
						server,
						busy,
						onEdit: openEdit,
						onRemove: (serverName) => void onRemove(serverName),
						onToggle
					}, server.serverName))
				]
			});
		}
		/** One server row: name + transport badge + enabled checkbox + edit/remove. */
		function ServerRow({ server, busy, onEdit, onRemove, onToggle }) {
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				"data-testid": "mcp-server-row",
				"data-server-name": server.serverName,
				className: mcp_section_module_css_default.rowCard,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: mcp_section_module_css_default.rowHead,
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							"data-testid": "mcp-server-name",
							className: mcp_section_module_css_default.rowName,
							title: server.serverName,
							children: server.serverName
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: mcp_section_module_css_default.rowTag,
							children: server.transport
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: mcp_section_module_css_default.enabledRow,
							title: "Checked, the server is enabled for sessions",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "checkbox",
								"data-testid": "mcp-server-enabled",
								checked: server.enabled,
								disabled: busy,
								onChange: (e) => onToggle(server, e.target.checked)
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: mcp_section_module_css_default.enabledName,
								children: "Enabled"
							})]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: mcp_section_module_css_default.rowActions,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: mcp_section_module_css_default.secondaryButton,
								disabled: busy,
								onClick: () => onEdit(server),
								children: "Edit"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: mcp_section_module_css_default.secondaryButton,
								disabled: busy,
								onClick: () => onRemove(server.serverName),
								children: "Remove"
							})]
						})
					]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: mcp_section_module_css_default.detail,
					children: server.transport === "stdio" ? [server.command, ...server.args].join(" ") : server.url
				})]
			});
		}
		/** The add/edit form; the transport select switches the visible fields. */
		function ServerForm({ draft, busy, onChange, onSave, onCancel, onRemove }) {
			const fields = fieldsFor(draft.transport);
			const original = draft.original;
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
				"data-testid": "mcp-form",
				className: mcp_section_module_css_default.rowCard,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("header", {
						className: mcp_section_module_css_default.rowHead,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: mcp_section_module_css_default.rowName,
							children: original === void 0 ? "Add server" : `Edit ${original.serverName}`
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: mcp_section_module_css_default.fieldRow,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: mcp_section_module_css_default.fieldLabel,
							children: "Name"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "text",
							className: mcp_section_module_css_default.textInput,
							value: draft.serverName,
							placeholder: "my-server",
							disabled: original !== void 0 || busy,
							onChange: (e) => onChange({
								...draft,
								serverName: e.target.value
							})
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: mcp_section_module_css_default.hint,
						children: "1-32 letters, digits, \"_\" or \"-\""
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: mcp_section_module_css_default.fieldRow,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: mcp_section_module_css_default.fieldLabel,
							children: "Transport"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("select", {
							className: mcp_section_module_css_default.textInput,
							value: draft.transport,
							disabled: busy,
							onChange: (e) => onChange({
								...draft,
								transport: e.target.value
							}),
							children: TRANSPORTS.map((transport) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("option", {
								value: transport,
								children: transport
							}, transport))
						})]
					}),
					fields.command && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: mcp_section_module_css_default.fieldRow,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: mcp_section_module_css_default.fieldLabel,
							children: "Command"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "text",
							className: mcp_section_module_css_default.textInput,
							value: draft.command,
							placeholder: "npx",
							disabled: busy,
							onChange: (e) => onChange({
								...draft,
								command: e.target.value
							})
						})]
					}),
					fields.args && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: mcp_section_module_css_default.fieldStack,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: mcp_section_module_css_default.fieldLabel,
							children: "Args (one per line)"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							className: mcp_section_module_css_default.argsInput,
							rows: 4,
							value: draft.argsText,
							disabled: busy,
							onChange: (e) => onChange({
								...draft,
								argsText: e.target.value
							})
						})]
					}),
					fields.url && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: mcp_section_module_css_default.fieldRow,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: mcp_section_module_css_default.fieldLabel,
							children: "URL"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "text",
							className: mcp_section_module_css_default.textInput,
							value: draft.url,
							placeholder: "https://host/mcp",
							disabled: busy,
							onChange: (e) => onChange({
								...draft,
								url: e.target.value
							})
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
						className: mcp_section_module_css_default.enabledRow,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "checkbox",
							checked: draft.enabled,
							disabled: busy,
							onChange: (e) => onChange({
								...draft,
								enabled: e.target.checked
							})
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: mcp_section_module_css_default.enabledName,
							children: "Enabled"
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: mcp_section_module_css_default.formActions,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								"data-testid": "mcp-save",
								className: mcp_section_module_css_default.saveButton,
								disabled: busy,
								onClick: onSave,
								children: busy ? "Saving…" : "Save"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: mcp_section_module_css_default.secondaryButton,
								disabled: busy,
								onClick: onCancel,
								children: "Cancel"
							}),
							original !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: mcp_section_module_css_default.secondaryButton,
								disabled: busy,
								onClick: () => onRemove(original.serverName),
								children: "Remove"
							})
						]
					})
				]
			});
		}
		/** Carrier failures carry code + message; anything else falls back to its text. */
		function errorText(error) {
			if (error instanceof McpSettingsError) return `${error.code}: ${error.message}`;
			return error instanceof Error ? error.message : String(error);
		}
		//#endregion
		//#region \0dsh-css:/home/apkawa/code/dsh-model-settings/packages/dsh-mcp-settings/src/client/mcp-pane.module.css.mjs
		const css = ".xXBtKa_pane{min-width:0;height:100%;min-height:0;color:var(--dsw-alias-label-primary);flex-direction:column;display:flex}.xXBtKa_stateText{color:var(--dsw-alias-label-tertiary);margin:0;padding:12px;font-size:14px;line-height:22px}.xXBtKa_error{flex-direction:column;gap:8px;padding:12px;display:flex}.xXBtKa_errorNotice{color:var(--dsw-alias-state-error-primary);margin:0;font-size:12px;line-height:18px}.xXBtKa_retry{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);height:28px;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;background:0 0;border-radius:14px;flex:none;align-self:flex-start;padding:0 10px;font-size:12px;line-height:18px}.xXBtKa_retry:hover{background:var(--dsw-alias-interactive-bg-hover)}.xXBtKa_list{--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);flex:auto;min-height:0;overflow-y:auto}.xXBtKa_row{border-bottom:1px solid var(--dsw-alias-border-l2);align-items:center;gap:8px;padding:8px 12px;display:flex}.xXBtKa_row:hover{background:var(--dsw-alias-interactive-bg-hover)}.xXBtKa_name{text-overflow:ellipsis;white-space:nowrap;flex:1 1 0;min-width:0;font-size:14px;font-weight:500;line-height:22px;overflow:hidden}.xXBtKa_tag{border:1px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-secondary);border-radius:4px;flex:none;padding:1px 6px;font-size:11px;line-height:16px}.xXBtKa_enabledRow{color:var(--dsw-alias-label-primary);flex:none;align-items:center;gap:8px;font-size:12px;line-height:18px;display:flex}.xXBtKa_enabledRow input[type=checkbox]{accent-color:var(--dsw-alias-brand-primary)}.xXBtKa_enabledName{color:var(--dsw-alias-label-secondary)}.xXBtKa_retry:focus-visible,.xXBtKa_enabledRow input[type=checkbox]:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-border-l3);outline:none}";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"@apkawa/dsh-mcp-settings/mcp-pane.module.css\"]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@apkawa/dsh-mcp-settings";
			tag.dataset.pluginCss = "@apkawa/dsh-mcp-settings/mcp-pane.module.css";
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var mcp_pane_module_css_default = {
			"errorNotice": "xXBtKa_errorNotice",
			"enabledRow": "xXBtKa_enabledRow",
			"enabledName": "xXBtKa_enabledName",
			"row": "xXBtKa_row",
			"pane": "xXBtKa_pane",
			"stateText": "xXBtKa_stateText",
			"list": "xXBtKa_list",
			"error": "xXBtKa_error",
			"retry": "xXBtKa_retry",
			"name": "xXBtKa_name",
			"tag": "xXBtKa_tag"
		};
		//#endregion
		//#region src/client/McpPane.tsx
		/**
		* The MCP right-sidebar tab body (browser half): a read-only list of the
		* configured servers (name + transport badge + enabled toggle). Mutation
		* forms stay in the settings section; the pane renders the same snapshot
		* store through the shared face's `useMcpSection` hook and toggles through
		* the face's `toggle`, so no RPC logic is duplicated here. Carrier failures
		* surface inline, never alerts.
		*/
		function McpPane(props) {
			const state = props.useMcpSection((snapshot) => snapshot);
			const [busy, setBusy] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(void 0);
			async function onToggle(server, enabled) {
				setError(void 0);
				setBusy(true);
				try {
					await props.toggle(server.serverName, enabled);
				} catch (e) {
					setError(e instanceof McpSettingsError ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : String(e));
				} finally {
					setBusy(false);
				}
			}
			if (state.phase === "loading") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-testid": "mcp-pane",
				className: mcp_pane_module_css_default.pane,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: mcp_pane_module_css_default.stateText,
					children: "Loading MCP servers…"
				})
			});
			if (state.phase === "error") return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-testid": "mcp-pane",
				className: mcp_pane_module_css_default.pane,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: mcp_pane_module_css_default.error,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: mcp_pane_module_css_default.errorNotice,
						role: "alert",
						children: state.error ?? "Failed to load MCP servers."
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: mcp_pane_module_css_default.retry,
						"data-testid": "mcp-retry",
						onClick: () => props.load(),
						children: "Retry"
					})]
				})
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-testid": "mcp-pane",
				className: mcp_pane_module_css_default.pane,
				children: [
					error !== void 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: mcp_pane_module_css_default.errorNotice,
						role: "alert",
						children: error
					}),
					state.servers.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: mcp_pane_module_css_default.stateText,
						children: "No MCP servers configured."
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: mcp_pane_module_css_default.list,
						children: state.servers.map((server) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							"data-testid": "mcp-row",
							"data-server-name": server.serverName,
							className: mcp_pane_module_css_default.row,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: mcp_pane_module_css_default.name,
									title: server.serverName,
									children: server.serverName
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: mcp_pane_module_css_default.tag,
									children: server.transport
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
									className: mcp_pane_module_css_default.enabledRow,
									title: "Checked, the server is enabled for sessions",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
										type: "checkbox",
										"data-testid": "mcp-enabled",
										checked: server.enabled,
										disabled: busy,
										onChange: (e) => void onToggle(server, e.target.checked)
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: mcp_pane_module_css_default.enabledName,
										children: "Enabled"
									})]
								})
							]
						}, server.serverName))
					})
				]
			});
		}
		//#endregion
		//#region src/client/index.ts
		/** The tab type's identity: the key its body registers under, and the kind it opens by. */
		const TAB_ID = "@apkawa/dsh-mcp-settings";
		const TAB_KIND = "mcp-settings";
		/**
		* Required services (cordis fiber inject). `sidebarRight` is injected unused
		* for now (future work: opening the tab on demand, as global-queue does).
		*/
		const inject = [
			"slots",
			"connection",
			"remote",
			"sidebarRight",
			"sidebarRightTabs"
		];
		function apply(ctx) {
			const face = createMcpFace(ctx.get("connection"), (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
				phase: "loading",
				servers: []
			}));
			face.load();
			ctx.slots.inject("settings.section", () => ctx.slots.register({
				name: "settings.section",
				id: "mcp-settings",
				order: 16,
				label: "MCP Servers",
				inject: () => face
			}, McpSection));
			ctx.effect(() => ctx.sidebarRightTabs.register({
				id: TAB_ID,
				kind: TAB_KIND,
				title: () => "MCP",
				guide: [{
					id: "mcp-settings",
					order: 0,
					title: () => "MCP"
				}]
			}), "mcp-settings: tab type");
			ctx.effect(() => ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
				name: "sidebar.right.pane.tab",
				key: TAB_ID,
				inject: () => face
			}, McpPane)), "mcp-settings: tab body");
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
