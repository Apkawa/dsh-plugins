window.__ModuleLoader__.load({
	id: "@apkawa/dsh-global-queue",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react_jsx_runtime = require("react/jsx-runtime");
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		//#region \0dsh-css:/home/apkawa/code/dsh-model-settings/packages/dsh-global-queue/src/client/add-to-queue.module.css.mjs
		const css$1 = ".ospz6G_capsule{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l3);height:28px;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;background:0 0;border-radius:14px;justify-content:center;align-items:center;gap:4px;padding:0 10px;font-size:12px;line-height:18px;display:inline-flex}.ospz6G_capsule:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.ospz6G_capsule:disabled{opacity:.4;cursor:not-allowed}.ospz6G_capsule:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-border-l3);outline:none}.ospz6G_icon{stroke:currentColor;flex:none}";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"@apkawa/dsh-global-queue/add-to-queue.module.css\"]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@apkawa/dsh-global-queue";
			tag.dataset.pluginCss = "@apkawa/dsh-global-queue/add-to-queue.module.css";
			tag.textContent = css$1;
			document.head.appendChild(tag);
		}
		var add_to_queue_module_css_default = {
			"capsule": "ospz6G_capsule",
			"icon": "ospz6G_icon"
		};
		//#endregion
		//#region src/client/add-to-queue.ts
		/**
		* The add control's target derivation: a blank session queues to a NEW
		* session (null target); a session with a conversation queues to ITSELF.
		* Extracted from the component so the derivation is unit-testable without a
		* DOM (the client half has no jsdom).
		*/
		function resolveTarget(blank, sessionId) {
			if (blank) return null;
			return sessionId;
		}
		/**
		* The currently selected agent preset, read through the hero slot's seat
		* inject face (`conversation.hero.agentPreset`): the seat store's `current`
		* is the staged pick.
		* @param slots - the slot registry face.
		* @param sessionId - the session the composer belongs to.
		* @returns the selected preset id; `undefined` when the seat is not registered.
		*/
		function resolveAgentPreset(slots, sessionId) {
			const entry = slots.entriesOfSlot("conversation.hero.agentPreset")[0];
			if (entry === void 0) return void 0;
			return entry.inject(sessionId).hooks.agentPresetSeat.getSnapshot().current;
		}
		/**
		* The `add` RPC payload the add flow sends over the /global-queue channel:
		* the queued text, its workspace, the target session, and the currently
		* selected agent preset.
		*/
		function buildAddPayload({ text, workspacePath, targetSessionId, agentPreset }) {
			return {
				text,
				workspacePath,
				targetSessionId,
				agentPreset
			};
		}
		//#endregion
		//#region src/client/AddToQueue.tsx
		/**
		* The "Add to queue" composer control (browser half): a button in the
		* composer's right control area (`conversation.input.right`, session scope)
		* that queues the composer's draft through the /global-queue channel. The
		* target session is derived from the session's blank signal — a blank
		* session queues to a new session, a session with a conversation queues to
		* itself — so a single click adds without a target choice.
		*
		* Styled as the dense capsule of the settings-panel design language (h28,
		* 14px corners, 12/18 text, a `border-l3` hairline, the shared focus ring)
		* with a leading 16px plus drawn in the label ink; every color resolves
		* through a `--dsw-alias-*` token.
		*/
		/** The "Add to queue" button; one click queues the draft for the context-derived target. */
		function AddToQueue(props) {
			const draft = props.useInput((state) => state.draft);
			const blank = props.useSession((state) => state.blank);
			const workspacePath = props.useWorkspaces((state) => state.items.find((workspace) => workspace.sessionIds.includes(props.sessionId))?.path);
			const add = () => {
				const text = draft.trim();
				if (text === "" || workspacePath === void 0) return;
				callRpc("add", buildAddPayload({
					text,
					workspacePath,
					targetSessionId: resolveTarget(blank, props.sessionId),
					agentPreset: resolveAgentPreset(props.slots, props.sessionId)
				})).then(() => {
					props.inputActions.setDraft("");
					refresh();
				});
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
				type: "button",
				className: add_to_queue_module_css_default.capsule,
				"data-testid": "global-queue-add",
				onClick: add,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
					className: add_to_queue_module_css_default.icon,
					width: 16,
					height: 16,
					viewBox: "0 0 16 16",
					fill: "none",
					"aria-hidden": "true",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
						d: "M8 2V14",
						stroke: "currentColor",
						strokeWidth: 1
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", {
						d: "M2 8H14",
						stroke: "currentColor",
						strokeWidth: 1
					})]
				}), "Add to queue"]
			});
		}
		//#endregion
		//#region \0dsh-css:/home/apkawa/code/dsh-model-settings/packages/dsh-global-queue/src/client/queue-pane.module.css.mjs
		const css = ".SQ4eDG_pane{min-width:0;height:100%;min-height:0;color:var(--dsw-alias-label-primary);flex-direction:column;display:flex}.SQ4eDG_empty{color:var(--dsw-alias-label-tertiary);margin:0;padding:12px;font-size:14px;line-height:22px}.SQ4eDG_list{--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);flex:auto;min-height:0;margin:0;padding:0;list-style:none;overflow-y:auto}.SQ4eDG_drag{cursor:grab;user-select:none;color:var(--dsw-alias-label-secondary);flex:none;font-size:14px;line-height:22px}.SQ4eDG_row{border-bottom:1px solid var(--dsw-alias-border-l2);flex-wrap:wrap;align-items:center;gap:4px 8px;padding:8px 12px;display:flex}.SQ4eDG_row:hover{background:var(--dsw-alias-interactive-bg-hover)}.SQ4eDG_shifted{opacity:.4}.SQ4eDG_dropTarget{outline:2px dashed var(--dsw-alias-border-l3);outline-offset:-2px}.SQ4eDG_dropTarget>*{opacity:0}.SQ4eDG_textWrap{flex:1 1 0;min-width:0}.SQ4eDG_text{min-width:0;color:var(--dsw-alias-label-primary);text-overflow:ellipsis;white-space:nowrap;cursor:pointer;font-size:14px;line-height:22px;display:block;overflow:hidden}.SQ4eDG_status{flex:none;font-size:12px;line-height:18px}.SQ4eDG_statusQueued{color:var(--dsw-alias-label-secondary)}.SQ4eDG_statusRunning{color:var(--dsw-alias-state-warn-label)}.SQ4eDG_statusDone{color:var(--dsw-alias-state-success-primary)}.SQ4eDG_statusInterrupted{color:var(--dsw-alias-state-error-primary)}.SQ4eDG_editWrap{flex-direction:column;flex:100%;gap:8px;min-width:0;display:flex}.SQ4eDG_edit{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);min-height:32px;max-height:200px;color:var(--dsw-alias-label-primary);font:inherit;resize:none;border-radius:8px;padding:0 10px;font-size:14px;line-height:22px;overflow-y:auto}.SQ4eDG_editActions{justify-content:flex-end;gap:8px;display:flex}.SQ4eDG_cancel,.SQ4eDG_save{box-sizing:border-box;height:28px;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;background:0 0;border:1px solid #0000;border-radius:14px;flex:none;padding:0 10px;font-size:12px;line-height:18px}.SQ4eDG_cancel:hover,.SQ4eDG_save:hover{background:var(--dsw-alias-interactive-bg-hover)}.SQ4eDG_save{border-color:var(--dsw-alias-border-l3)}.SQ4eDG_editButton,.SQ4eDG_remove{box-sizing:border-box;height:28px;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:none;border-radius:14px;flex:none;justify-content:center;align-items:center;padding:0;display:inline-flex}.SQ4eDG_editButton:hover,.SQ4eDG_remove:hover{background:var(--dsw-alias-interactive-bg-hover)}.SQ4eDG_stats{color:var(--dsw-alias-label-tertiary);flex:none;font-size:12px;line-height:18px}.SQ4eDG_open{color:var(--dsw-alias-label-tertiary);cursor:pointer;flex:none;align-items:center;gap:4px;font-size:12px;line-height:18px;text-decoration:none;display:inline-flex}.SQ4eDG_open:hover{text-decoration:underline}.SQ4eDG_openDisabled{cursor:default;opacity:.5}.SQ4eDG_openDisabled:hover{text-decoration:none}.SQ4eDG_edit:focus-visible,.SQ4eDG_editButton:focus-visible,.SQ4eDG_cancel:focus-visible,.SQ4eDG_save:focus-visible,.SQ4eDG_remove:focus-visible,.SQ4eDG_open:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-border-l3);outline:none}";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"@apkawa/dsh-global-queue/queue-pane.module.css\"]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@apkawa/dsh-global-queue";
			tag.dataset.pluginCss = "@apkawa/dsh-global-queue/queue-pane.module.css";
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var queue_pane_module_css_default = {
			"empty": "SQ4eDG_empty",
			"dropTarget": "SQ4eDG_dropTarget",
			"textWrap": "SQ4eDG_textWrap",
			"statusQueued": "SQ4eDG_statusQueued",
			"edit": "SQ4eDG_edit",
			"editActions": "SQ4eDG_editActions",
			"cancel": "SQ4eDG_cancel",
			"editButton": "SQ4eDG_editButton",
			"stats": "SQ4eDG_stats",
			"statusRunning": "SQ4eDG_statusRunning",
			"open": "SQ4eDG_open",
			"statusInterrupted": "SQ4eDG_statusInterrupted",
			"pane": "SQ4eDG_pane",
			"text": "SQ4eDG_text",
			"editWrap": "SQ4eDG_editWrap",
			"shifted": "SQ4eDG_shifted",
			"status": "SQ4eDG_status",
			"statusDone": "SQ4eDG_statusDone",
			"remove": "SQ4eDG_remove",
			"openDisabled": "SQ4eDG_openDisabled",
			"row": "SQ4eDG_row",
			"save": "SQ4eDG_save",
			"drag": "SQ4eDG_drag",
			"list": "SQ4eDG_list"
		};
		//#endregion
		//#region src/client/format.ts
		/**
		* The compact per-item stats line: `<runtime>, <tokens>`, with the runtime part
		* omitted when the item has no start/end times and the tokens part omitted when
		* it has no stats; `''` when neither part is present.
		* @param item - the queued item to format.
		* @returns the joined stats line, or `''`.
		*/
		function formatStats(item) {
			const parts = [];
			if (item.startedAt !== void 0 && item.endedAt !== void 0) parts.push(formatRuntime(item.endedAt - item.startedAt));
			if (item.stats !== void 0) parts.push(formatTokens(item.stats.tokens));
			return parts.join(", ");
		}
		/**
		* A duration as its two largest non-zero units (`1d 3h`, `3h 25m`, `25m`,
		* `45s`); minutes and seconds are always two-digit padded, and a zero or
		* sub-second duration renders as `0s`.
		*/
		function formatRuntime(ms) {
			const totalSeconds = Math.max(0, Math.floor(ms / 1e3));
			const rendered = [
				[Math.floor(totalSeconds / 86400), "d"],
				[Math.floor(totalSeconds % 86400 / 3600), "h"],
				[Math.floor(totalSeconds % 3600 / 60), "m"],
				[totalSeconds % 60, "s"]
			].filter(([value]) => value > 0).slice(0, 2).map(([value, unit]) => `${unit === "m" || unit === "s" ? value.toString().padStart(2, "0") : value}${unit}`);
			if (rendered.length === 0) return "0s";
			return rendered.join(" ");
		}
		/** A token count as `30.5M` / `1.2K` / `500` (>=1e6 -> M, >=1e3 -> K, below -> integer). */
		function formatTokens(tokens) {
			if (tokens >= 1e6) return `${(tokens / 1e6).toFixed(1)}M`;
			if (tokens >= 1e3) return `${(tokens / 1e3).toFixed(1)}K`;
			return `${Math.round(tokens)}`;
		}
		/**
		* The workspace's display name: the last non-empty segment of its path (both
		* separator styles), `''` when the path carries no segment (empty or root).
		* @param workspacePath - the workspace's absolute path.
		* @returns the display name, or `''`.
		*/
		function workspaceName(workspacePath) {
			return workspacePath.split(/[\\/]/).filter((segment) => segment !== "").pop() ?? "";
		}
		//#endregion
		//#region src/client/QueuePane.tsx
		/** The status label's state token class, by status. */
		const statusClass = {
			queued: queue_pane_module_css_default.statusQueued,
			running: queue_pane_module_css_default.statusRunning,
			done: queue_pane_module_css_default.statusDone,
			interrupted: queue_pane_module_css_default.statusInterrupted
		};
		/** The "Show queue" tab body: one row per queued item in file order. */
		function QueuePane(props) {
			const [items, setItems] = (0, react.useState)(getItems);
			const [draggingId, setDraggingId] = (0, react.useState)(null);
			const [dragOverIndex, setDragOverIndex] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				const unsubscribe = subscribe(setItems);
				refresh();
				return unsubscribe;
			}, []);
			const drop = () => {
				if (draggingId === null || dragOverIndex === null) return;
				const carriedIndex = items.findIndex((candidate) => candidate.id === draggingId);
				if (carriedIndex === -1) return;
				callRpc("reorder", {
					id: draggingId,
					toIndex: carriedIndex <= dragOverIndex ? dragOverIndex - 1 : dragOverIndex
				}).then(() => refresh());
			};
			const remove = (id) => {
				callRpc("remove", { id }).then(() => refresh());
			};
			const endDrag = () => {
				setDraggingId(null);
				setDragOverIndex(null);
			};
			if (items.length === 0) return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-testid": "global-queue-pane",
				className: queue_pane_module_css_default.pane,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: queue_pane_module_css_default.empty,
					children: "Queue is empty"
				})
			});
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				"data-testid": "global-queue-pane",
				className: queue_pane_module_css_default.pane,
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: queue_pane_module_css_default.list,
					children: items.map((item, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Row, {
						item,
						shifted: dragOverIndex !== null && index < dragOverIndex,
						dropTarget: dragOverIndex === index,
						onDragStart: () => setDraggingId(item.id),
						onDragEnd: endDrag,
						onDragOver: () => setDragOverIndex(index),
						onDrop: drop,
						onRemove: remove,
						onOpenSession: props.openSession
					}, item.id))
				})
			});
		}
		function Row(props) {
			const { item } = props;
			const editable = item.status === "queued";
			const [editing, setEditing] = (0, react.useState)(false);
			const [draft, setDraft] = (0, react.useState)(item.text);
			const textarea = (0, react.useRef)(null);
			const rowRef = (0, react.useRef)(null);
			const settled = (0, react.useRef)(false);
			const grow = () => {
				const el = textarea.current;
				if (el === null) return;
				el.style.height = "auto";
				el.style.height = `${el.scrollHeight}px`;
			};
			(0, react.useEffect)(() => {
				if (editing) grow();
			}, [editing]);
			const beginEdit = () => {
				settled.current = false;
				setDraft(item.text);
				setEditing(true);
			};
			const commitEdit = () => {
				if (settled.current) return;
				settled.current = true;
				if (draft.trim() === "") {
					setEditing(false);
					return;
				}
				setEditing(false);
				callRpc("editText", {
					id: item.id,
					text: draft
				}).then(() => refresh());
			};
			const discardEdit = () => {
				if (settled.current) return;
				settled.current = true;
				setEditing(false);
			};
			const onDragStart = (event) => {
				event.dataTransfer.setData("text/plain", item.id);
				const row = rowRef.current;
				if (row !== null) {
					const rect = row.getBoundingClientRect();
					event.dataTransfer.setDragImage(row, event.clientX - rect.left, event.clientY - rect.top);
				}
				props.onDragStart();
			};
			const onDragOver = (event) => {
				event.preventDefault();
				props.onDragOver();
			};
			const onDrop = (event) => {
				event.preventDefault();
				props.onDrop();
			};
			const stats = formatStats(item);
			const sessionId = item.sessionId;
			const workspace = workspaceName(item.workspacePath);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: rowRef,
				"data-testid": "global-queue-row",
				"data-item-id": item.id,
				className: `${queue_pane_module_css_default.row} ${props.shifted ? queue_pane_module_css_default.shifted : ""} ${props.dropTarget ? queue_pane_module_css_default.dropTarget : ""}`.trim(),
				onDragOver,
				onDrop,
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						"data-testid": "global-queue-drag",
						className: queue_pane_module_css_default.drag,
						draggable: true,
						onDragStart,
						onDragEnd: props.onDragEnd,
						children: "⋮⋮"
					}),
					editing ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: queue_pane_module_css_default.editWrap,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							"data-testid": "global-queue-edit",
							ref: textarea,
							className: queue_pane_module_css_default.edit,
							value: draft,
							rows: 1,
							autoFocus: true,
							onChange: (event) => setDraft(event.target.value),
							onInput: grow,
							onKeyDown: (event) => {
								if (event.key === "Escape") discardEdit();
							}
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: queue_pane_module_css_default.editActions,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: queue_pane_module_css_default.cancel,
								"data-testid": "global-queue-cancel",
								onClick: discardEdit,
								children: "Cancel"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: queue_pane_module_css_default.save,
								"data-testid": "global-queue-save",
								onClick: commitEdit,
								children: "Save"
							})]
						})]
					}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: queue_pane_module_css_default.textWrap,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: queue_pane_module_css_default.text,
							onDoubleClick: editable ? beginEdit : void 0,
							children: item.text
						})
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: `${queue_pane_module_css_default.status} ${statusClass[item.status]}`,
						"data-testid": "global-queue-status",
						children: item.status
					}),
					editable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: queue_pane_module_css_default.editButton,
						"data-testid": "global-queue-edit-button",
						"aria-label": "Edit",
						onClick: beginEdit,
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconEditOutlineRegular, { size: 16 })
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: queue_pane_module_css_default.remove,
						"data-testid": "global-queue-remove",
						"aria-label": "Remove",
						onClick: () => props.onRemove(item.id),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconTrashOutlineRegular, { size: 16 })
					}),
					stats !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						className: queue_pane_module_css_default.stats,
						"data-testid": "global-queue-stats",
						children: stats
					}),
					workspace !== "" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
						"data-testid": "global-queue-open",
						"aria-label": sessionId !== void 0 ? "Open session" : "Workspace",
						"aria-disabled": sessionId === void 0,
						className: `${queue_pane_module_css_default.open} ${sessionId === void 0 ? queue_pane_module_css_default.openDisabled : ""}`.trim(),
						href: "#",
						onClick: (event) => {
							event.preventDefault();
							if (sessionId === void 0) return;
							props.onOpenSession(sessionId);
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconFolderCloseRegular, { size: 12 }), workspace]
					})
				]
			});
		}
		//#endregion
		//#region src/client/index.ts
		/** The logical RPC channel this plugin owns on the connection transport (the Host's /global-queue route). */
		const CHANNEL = "/global-queue";
		/** The tab type's identity: the key its body registers under, and the kind it opens by. */
		const TAB_ID = "@apkawa/dsh-global-queue";
		const TAB_KIND = "global-queue";
		let connection;
		/** One unary call over the plugin-owned channel, unwrapping the RPC result. */
		async function callRpc(method, payload) {
			if (connection === void 0) throw new Error("global-queue client is not connected");
			const result = await connection.rpc.call(CHANNEL, method, payload);
			if (!result.ok) throw new Error(result.error.message);
			return result.value;
		}
		/** The shared queue snapshot; the tab body reads it through getItems/subscribe. */
		const state = { items: [] };
		const listeners = /* @__PURE__ */ new Set();
		/** Subscribe to queue updates; returns the unsubscribe. */
		function subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
		/** The current queue items. */
		function getItems() {
			return state.items;
		}
		/** Re-list the queue from the Host and publish it to the subscribers. */
		async function refresh() {
			const result = await callRpc("list", {});
			state.items = result.items;
			listeners.forEach((listener) => listener(result.items));
		}
		/** The cordis services this plugin's apply reads. */
		const inject = [
			"connection",
			"slots",
			"sidebarRight",
			"sidebarRightTabs",
			"uiWorkspace"
		];
		/**
		* Bind the shared store to the connection and register the "Show queue" tab.
		* @param ctx - the browser plugin context.
		*/
		function apply(ctx) {
			connection = ctx.get("connection");
			const slots = ctx.get("slots");
			const sidebarRight = ctx.get("sidebarRight");
			const sidebarRightTabs = ctx.get("sidebarRightTabs");
			const uiWorkspace = ctx.get("uiWorkspace");
			ctx.effect(() => sidebarRightTabs.register({
				id: TAB_ID,
				kind: TAB_KIND,
				title: () => "Show queue",
				guide: [{
					id: "show-queue",
					order: 40,
					title: () => "Show queue",
					description: () => "The prompts queued for this workspace"
				}]
			}), "global-queue: tab type");
			ctx.effect(() => slots.inject("sidebar.right.pane.tab", () => slots.register({
				name: "sidebar.right.pane.tab",
				key: TAB_ID,
				inject: () => ({ openSession: (sessionId) => uiWorkspace.openSession(sessionId) })
			}, QueuePane)), "global-queue: tab body");
			ctx.effect(() => slots.inject("conversation.input.right", () => slots.register({
				name: "conversation.input.right",
				id: "global-queue-add",
				order: 10,
				inject: () => ({ slots })
			}, AddToQueue)), "global-queue: add control");
			ctx.effect(() => {
				let pending;
				const open = (sessionId) => {
					if (pending !== sessionId) return;
					try {
						sidebarRight.openTab(TAB_KIND);
					} catch {
						setTimeout(() => open(sessionId), 0);
					}
				};
				const sync = () => {
					pending = sidebarRight.mounted.getSnapshot();
					if (pending === void 0) return;
					open(pending);
				};
				const unsubscribe = sidebarRight.mounted.subscribe(sync);
				sync();
				return unsubscribe;
			}, "global-queue: open the page");
			refresh();
		}
		//#endregion
		exports.apply = apply;
		exports.callRpc = callRpc;
		exports.getItems = getItems;
		exports.inject = inject;
		exports.refresh = refresh;
		exports.subscribe = subscribe;
		return module.exports;
	}
});
