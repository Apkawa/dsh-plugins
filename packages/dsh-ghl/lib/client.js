window.__ModuleLoader__.load({
	id: "@apkawa/dsh-ghl",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region \0dsh-css:/home/apkawa/code/dsh-model-settings/packages/dsh-ghl/src/client/issue-pane.module.css.mjs
		const css = ".bAOXFW_pane{min-width:0;height:100%;min-height:0;color:var(--dsw-alias-label-primary);flex-direction:column;display:flex}.bAOXFW_error{flex-direction:column;gap:2px;padding:12px;display:flex}.bAOXFW_errorMessage{color:var(--dsw-alias-state-error-primary);margin:0;font-size:14px;line-height:22px}.bAOXFW_errorCode{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.bAOXFW_empty{color:var(--dsw-alias-label-tertiary);margin:0;padding:12px;font-size:14px;line-height:22px}.bAOXFW_loading{min-height:0;color:var(--dsw-alias-label-secondary);flex-direction:column;flex:auto;justify-content:center;align-items:center;gap:8px;padding:12px;font-size:12px;line-height:18px;display:flex}.bAOXFW_list{--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);flex:auto;min-height:0;margin:0;padding:0;list-style:none;overflow-y:auto}.bAOXFW_row{border-bottom:1px solid var(--dsw-alias-border-l2);cursor:pointer;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:8px 12px;display:flex}.bAOXFW_row:hover{background:var(--dsw-alias-interactive-bg-hover)}.bAOXFW_ref{color:var(--dsw-alias-label-tertiary);flex:none;font-size:12px;line-height:18px}.bAOXFW_text{min-width:0;color:var(--dsw-alias-label-primary);text-overflow:ellipsis;white-space:nowrap;flex:1 1 0;font-size:14px;line-height:22px;overflow:hidden}.bAOXFW_status{flex:none;font-size:12px;line-height:18px}.bAOXFW_statusOpen{color:var(--dsw-alias-state-success-primary)}.bAOXFW_statusClosed{color:var(--dsw-alias-label-secondary)}.bAOXFW_label{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);border-radius:9px;flex:none;padding:0 6px;font-size:12px;line-height:18px}.bAOXFW_detail{--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);flex-direction:column;flex:auto;gap:8px;min-height:0;padding:12px;display:flex;overflow-y:auto}.bAOXFW_back{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);height:28px;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;background:0 0;border-radius:14px;flex:none;align-self:flex-start;padding:0 10px;font-size:12px;line-height:18px}.bAOXFW_back:hover{background:var(--dsw-alias-interactive-bg-hover)}.bAOXFW_ghost{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);height:28px;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;background:0 0;border-radius:14px;flex:none;align-self:flex-start;padding:0 10px;font-size:12px;line-height:18px}.bAOXFW_ghost:hover{background:var(--dsw-alias-interactive-bg-hover)}.bAOXFW_ghost:disabled{opacity:.4;cursor:default}.bAOXFW_toolbar{flex:none;padding:8px 12px}.bAOXFW_busyDot{margin-left:4px}.bAOXFW_detailHeader{flex-wrap:wrap;align-items:center;gap:4px 8px;display:flex}.bAOXFW_title{color:var(--dsw-alias-label-primary);margin:0;font-size:16px;line-height:24px}.bAOXFW_body{color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:break-word;margin:0;font-size:14px;line-height:22px}.bAOXFW_link{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;text-decoration:none}.bAOXFW_link:hover{text-decoration:underline}.bAOXFW_back:focus-visible,.bAOXFW_ghost:focus-visible,.bAOXFW_row:focus-visible,.bAOXFW_link:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-border-l3);outline:none}";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"@apkawa/dsh-ghl/issue-pane.module.css\"]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@apkawa/dsh-ghl";
			tag.dataset.pluginCss = "@apkawa/dsh-ghl/issue-pane.module.css";
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var issue_pane_module_css_default = {
			"status": "bAOXFW_status",
			"title": "bAOXFW_title",
			"row": "bAOXFW_row",
			"statusOpen": "bAOXFW_statusOpen",
			"loading": "bAOXFW_loading",
			"link": "bAOXFW_link",
			"list": "bAOXFW_list",
			"error": "bAOXFW_error",
			"pane": "bAOXFW_pane",
			"ref": "bAOXFW_ref",
			"errorCode": "bAOXFW_errorCode",
			"text": "bAOXFW_text",
			"busyDot": "bAOXFW_busyDot",
			"detailHeader": "bAOXFW_detailHeader",
			"toolbar": "bAOXFW_toolbar",
			"errorMessage": "bAOXFW_errorMessage",
			"label": "bAOXFW_label",
			"back": "bAOXFW_back",
			"ghost": "bAOXFW_ghost",
			"empty": "bAOXFW_empty",
			"body": "bAOXFW_body",
			"statusClosed": "bAOXFW_statusClosed",
			"detail": "bAOXFW_detail"
		};
		//#endregion
		//#region src/client/format.ts
		/**
		* The row's state token: the issue's state as its display label, the key the
		* pane uses to pick the status label's color class.
		* @param issue - the issue to label.
		* @returns the token for the status label.
		*/
		function statusToken(issue) {
			return issue.state;
		}
		/**
		* The issue's short reference: `#<number>`.
		* @param number - the issue number.
		* @returns the reference string.
		*/
		function issueRef(number) {
			return `#${number}`;
		}
		//#endregion
		//#region src/client/IssuePane.tsx
		/** The status token's class, by issue state. */
		const statusClass = {
			open: issue_pane_module_css_default.statusOpen,
			closed: issue_pane_module_css_default.statusClosed
		};
		/** The "Issues" tab body: one row per issue; clicking a row opens its detail. */
		function IssuePane(props) {
			const workspacePath = props.useWorkspaces((state) => state.items.find((workspace) => workspace.sessionIds.includes(props.sessionId))?.path);
			const [repo, setRepo] = (0, react.useState)(getRepo);
			const [issues, setIssues] = (0, react.useState)(getIssues);
			const [selected, setSelected] = (0, react.useState)(getSelected);
			const [error, setError] = (0, react.useState)(getError);
			const [listLoading, setListLoading] = (0, react.useState)(getListLoading);
			const [issueLoading, setIssueLoading] = (0, react.useState)(getIssueLoading);
			const [loadingNumber, setLoadingNumber] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				const unsubscribe = subscribe(() => {
					setRepo(getRepo());
					setIssues(getIssues());
					setSelected(getSelected());
					setError(getError());
					setListLoading(getListLoading());
					setIssueLoading(getIssueLoading());
				});
				refresh(workspacePath);
				return unsubscribe;
			}, [workspacePath]);
			if (listLoading && issues.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-testid": "ghl-pane",
				className: issue_pane_module_css_default.pane,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: issue_pane_module_css_default.loading,
					"data-testid": "ghl-loading-list",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, { state: "ongoing" }), "Loading issues…"]
				})
			});
			if (repo === null) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-testid": "ghl-pane",
				className: issue_pane_module_css_default.pane,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: issue_pane_module_css_default.empty,
					"data-testid": "ghl-missing-repo",
					children: "No GitHub repository detected for this workspace"
				})
			});
			if (error !== null) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-testid": "ghl-pane",
				className: issue_pane_module_css_default.pane,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: issue_pane_module_css_default.error,
					"data-testid": "ghl-error",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: issue_pane_module_css_default.errorMessage,
							children: error.message
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: issue_pane_module_css_default.errorCode,
							children: error.code
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: issue_pane_module_css_default.ghost,
							"data-testid": "ghl-reload",
							onClick: () => void refresh(workspacePath),
							children: "Reload"
						})
					]
				})
			});
			if (issueLoading) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-testid": "ghl-pane",
				className: issue_pane_module_css_default.pane,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: issue_pane_module_css_default.loading,
					"data-testid": "ghl-loading-issue",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, { state: "ongoing" }),
						"Loading issue ",
						loadingNumber !== null ? `#${loadingNumber}` : "…",
						"…"
					]
				})
			});
			if (selected !== null) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-testid": "ghl-pane",
				className: issue_pane_module_css_default.pane,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: issue_pane_module_css_default.detail,
					"data-testid": "ghl-detail",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: issue_pane_module_css_default.back,
							"data-testid": "ghl-back",
							onClick: back,
							children: "Back"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
							className: issue_pane_module_css_default.detailHeader,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: issue_pane_module_css_default.ref,
									"data-testid": "ghl-detail-ref",
									children: issueRef(selected.number)
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: `${issue_pane_module_css_default.status} ${statusClass[selected.state]}`,
									"data-testid": "ghl-detail-status",
									children: statusToken(selected)
								}),
								selected.labels.map((label) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: issue_pane_module_css_default.label,
									children: label
								}, label))
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h2", {
							className: issue_pane_module_css_default.title,
							"data-testid": "ghl-detail-title",
							children: selected.title
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							className: issue_pane_module_css_default.body,
							"data-testid": "ghl-detail-body",
							children: selected.body
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
							className: issue_pane_module_css_default.link,
							"data-testid": "ghl-detail-link",
							href: selected.htmlUrl,
							target: "_blank",
							rel: "noreferrer",
							children: "View on GitHub"
						})
					]
				})
			});
			if (issues.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-testid": "ghl-pane",
				className: issue_pane_module_css_default.pane,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: issue_pane_module_css_default.empty,
					"data-testid": "ghl-empty",
					children: "No issues"
				})
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-testid": "ghl-pane",
				className: issue_pane_module_css_default.pane,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: issue_pane_module_css_default.toolbar,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
						type: "button",
						className: issue_pane_module_css_default.ghost,
						"data-testid": "ghl-refresh",
						disabled: listLoading,
						onClick: (e) => {
							refresh(workspacePath, e.ctrlKey);
						},
						children: ["Refresh", listLoading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: issue_pane_module_css_default.busyDot,
							"data-testid": "ghl-refresh-busy",
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.StateDot, { state: "ongoing" })
						})]
					})
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: issue_pane_module_css_default.list,
					children: issues.map((issue) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						"data-testid": "ghl-row",
						"data-issue-number": issue.number,
						role: "button",
						className: issue_pane_module_css_default.row,
						onClick: () => {
							setLoadingNumber(issue.number);
							select(issue.number, workspacePath);
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: issue_pane_module_css_default.ref,
								"data-testid": "ghl-row-ref",
								children: issueRef(issue.number)
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: issue_pane_module_css_default.text,
								children: issue.title
							}),
							issue.labels.map((label) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: issue_pane_module_css_default.label,
								children: label
							}, label)),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								className: `${issue_pane_module_css_default.status} ${statusClass[issue.state]}`,
								"data-testid": "ghl-row-status",
								children: statusToken(issue)
							})
						]
					}, issue.number))
				})]
			});
		}
		//#endregion
		//#region src/client/index.ts
		/**
		* The ghl plugin, browser half. It binds the shared issue snapshot store to
		* the Host's /ghl RPC channel and registers the "Issues" right-sidebar tab:
		* the tab type into `ctx.sidebarRightTabs` and the body under the keyed
		* `sidebar.right.pane.tab` seat.
		*/
		/** The logical RPC channel this plugin owns on the connection transport (the Host's /ghl route). */
		const CHANNEL = "/ghl";
		/** A typed RPC failure: the carrier's code, message, and details. */
		var RpcError = class extends Error {
			code;
			details;
			constructor(message, code, details) {
				super(message);
				this.code = code;
				this.details = details;
			}
		};
		/** The tab type's identity: the key its body registers under, and the kind it opens by. */
		const TAB_ID = "@apkawa/dsh-ghl";
		const TAB_KIND = "ghl";
		let connection;
		/** One unary call over the plugin-owned channel, unwrapping the RPC result. */
		async function callRpc(method, payload) {
			if (connection === void 0) throw new Error("ghl client is not connected");
			const result = await connection.rpc.call(CHANNEL, method, payload);
			if (!result.ok) throw new RpcError(result.error.message, result.error.code, result.error.details);
			return result.value;
		}
		/** The store's RPC seam; the default rides the live channel, the unit tests point it at a fake. */
		let rpc = (method, payload) => callRpc(method, payload);
		/** Point the store's RPC seam at a call (the unit tests' fake). */
		function setRpc(call) {
			rpc = call;
		}
		/** The shared issue snapshot: the detected repo, its issues, the selected one, the last RPC failure, and the in-flight flags. */
		const state = {
			repo: null,
			issues: [],
			selected: null,
			error: null,
			listLoading: false,
			issueLoading: false
		};
		const listeners = /* @__PURE__ */ new Set();
		/** Subscribe to snapshot updates; returns the unsubscribe. */
		function subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
		/** The detected repository, or null when the workspace has none. */
		function getRepo() {
			return state.repo;
		}
		/** The current issue list. */
		function getIssues() {
			return state.issues;
		}
		/** The selected issue, or null while the list view is shown. */
		function getSelected() {
			return state.selected;
		}
		/** The last RPC failure's code and message, or null while the snapshot is healthy. */
		function getError() {
			return state.error;
		}
		/** True while a refresh (detection or list) RPC is in flight. */
		function getListLoading() {
			return state.listLoading;
		}
		/** True while the getIssue RPC for a selection is in flight. */
		function getIssueLoading() {
			return state.issueLoading;
		}
		/** The `workspacePath` key for an RPC payload, present only for a non-empty path (the Host falls back to its workspace registry otherwise). */
		function workspacePayload(workspacePath) {
			if (typeof workspacePath === "string" && workspacePath.length > 0) return { workspacePath };
			return {};
		}
		/** Re-detect the repo and re-list its issues from the Host, then publish. With `force` the list call clears the Host's cache first. */
		async function refresh(workspacePath, force) {
			state.listLoading = true;
			publish();
			const payload = workspacePayload(workspacePath);
			let detected;
			try {
				detected = await rpc("detectRepo", payload);
			} catch (err) {
				state.repo = null;
				state.issues = [];
				state.error = asRpcError(err);
				state.listLoading = false;
				publish();
				return;
			}
			state.repo = detected.repo;
			if (detected.repo === null) {
				state.issues = [];
				state.error = null;
				state.listLoading = false;
				publish();
				return;
			}
			let listed;
			try {
				listed = await rpc("listIssues", force === true ? {
					...payload,
					force: true
				} : payload);
			} catch (err) {
				state.issues = [];
				state.error = asRpcError(err);
				state.listLoading = false;
				publish();
				return;
			}
			state.issues = listed.issues;
			state.error = null;
			state.listLoading = false;
			publish();
		}
		/** Fetch one issue by number, set it as the selected one, and publish. */
		async function select(number, workspacePath) {
			state.issueLoading = true;
			publish();
			let fetched;
			try {
				fetched = await rpc("getIssue", {
					number,
					...workspacePayload(workspacePath)
				});
			} catch (err) {
				state.error = asRpcError(err);
				state.issueLoading = false;
				publish();
				return;
			}
			state.selected = fetched.issue;
			state.error = null;
			state.issueLoading = false;
			publish();
		}
		/** Clear the selected issue (back to the list) and publish. */
		function back() {
			state.selected = null;
			publish();
		}
		/**
		* Read the failure envelope off a thrown RPC error — the typed `RpcError` in
		* production, a structural double (an `Error` carrying `code`) in the tests.
		* Anything that is not an RPC failure lands on `internal`.
		*/
		function asRpcError(err) {
			if (err instanceof Error) {
				const code = err.code;
				if (typeof code === "string") return {
					code,
					message: err.message
				};
			}
			return {
				code: "internal",
				message: err instanceof Error ? err.message : String(err)
			};
		}
		/** Publish the snapshot to the subscribers. */
		function publish() {
			listeners.forEach((listener) => listener());
		}
		/** The cordis services this plugin's apply reads. */
		const inject = [
			"connection",
			"slots",
			"sidebarRight",
			"sidebarRightTabs",
			"workspaces"
		];
		/**
		* Bind the store to the connection and register the "Issues" tab.
		* @param ctx - the browser plugin context.
		*/
		function apply(ctx) {
			connection = ctx.get("connection");
			const slots = ctx.get("slots");
			const sidebarRightTabs = ctx.get("sidebarRightTabs");
			const workspaces = ctx.get("workspaces");
			const useWorkspaces = (selector) => (0, react.useSyncExternalStore)((onChange) => workspaces.list.subscribe(onChange), () => selector(workspaces.list.getSnapshot()));
			ctx.effect(() => sidebarRightTabs.register({
				id: TAB_ID,
				kind: TAB_KIND,
				title: () => "Issues",
				guide: [{
					id: TAB_KIND,
					order: 0,
					title: () => "Issues"
				}]
			}), "ghl: tab type");
			ctx.effect(() => slots.inject("sidebar.right.pane.tab", () => slots.register({
				name: "sidebar.right.pane.tab",
				key: TAB_ID,
				inject: () => ({ useWorkspaces })
			}, IssuePane)), "ghl: tab body");
			refresh();
		}
		//#endregion
		exports.RpcError = RpcError;
		exports.apply = apply;
		exports.back = back;
		exports.callRpc = callRpc;
		exports.getError = getError;
		exports.getIssueLoading = getIssueLoading;
		exports.getIssues = getIssues;
		exports.getListLoading = getListLoading;
		exports.getRepo = getRepo;
		exports.getSelected = getSelected;
		exports.inject = inject;
		exports.refresh = refresh;
		exports.select = select;
		exports.setRpc = setRpc;
		exports.subscribe = subscribe;
		return module.exports;
	}
});
