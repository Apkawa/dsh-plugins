window.__ModuleLoader__.load({
	id: "@apkawa/dsh-attach-editor",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		let react_dom = require("react-dom");
		//#region ../image-editor/lib/scene.js
		const DEFAULT_COLOR = "#E5484D";
		const HIGHLIGHTER_COLOR = "#FFD666";
		const HIGHLIGHTER_OPACITY = .4;
		const FONT_SIZE_PRESETS = [
			12,
			14,
			18,
			24,
			32,
			48
		];
		/** Estimated glyph metrics: the pure model has no font engine, so a text box is an estimate the renderer corrects. */
		const GLYPH_WIDTH = .6;
		const LINE_HEIGHT = 1.5;
		const COLOR_PRESETS = [
			DEFAULT_COLOR,
			HIGHLIGHTER_COLOR,
			"#F5A623",
			"#2F80ED",
			"#27AE60",
			"#9B51E0",
			"#1A1A1A",
			"#FFFFFF"
		];
		const WIDTH_PRESETS = [
			2,
			4,
			8,
			14
		];
		/** Starting color of each tool: select keeps the yellow highlight color, drawing tools start red. */
		const TOOL_DEFAULT_COLORS = {
			select: HIGHLIGHTER_COLOR,
			marker: DEFAULT_COLOR,
			highlighter: DEFAULT_COLOR,
			arrow: DEFAULT_COLOR,
			rect: DEFAULT_COLOR,
			text: DEFAULT_COLOR,
			step: DEFAULT_COLOR,
			speech: DEFAULT_COLOR,
			leader: DEFAULT_COLOR
		};
		/** Starting thickness of each tool: the highlighter starts at its own 14 px, the thin-line tools — arrow, rect, leader — plus the step ring at 4 px, every other tool at the default width. */
		const TOOL_DEFAULT_WIDTHS = {
			select: 8,
			marker: 8,
			highlighter: 14,
			arrow: 4,
			rect: 4,
			text: 8,
			step: 4,
			speech: 8,
			leader: 4
		};
		/** Extent of a label: the widest line sets the width, every line is LINE_HEIGHT tall. */
		function textExtent(text, fontSize) {
			const lines = text.split("\n");
			return {
				w: lines.reduce((widest, line) => Math.max(widest, line.length * GLYPH_WIDTH * fontSize), 0),
				h: lines.length * fontSize * LINE_HEIGHT
			};
		}
		/** Callout dot radius as a multiple of the stroke width: thicker than the shaft, so hit and render draw and catch the same dot. */
		const LEADER_DOT_RADIUS_FACTOR = 1.5;
		/**
		* Span of a callout shelf: it starts at the shaft tip `to` and runs away from the shaft — rightward
		* on a right drag, leftward on a left drag — for the fixed length, at the shelf's own y. A vertical
		* drag (dx === 0) has no direction to flip on, so it keeps the right span.
		*/
		function leaderShelfSpan(from, to) {
			if (to[0] - from[0] < 0) return {
				x0: to[0] - 43,
				x1: to[0],
				y: to[1]
			};
			return {
				x0: to[0],
				x1: to[0] + 43,
				y: to[1]
			};
		}
		function counterIds(start = 1) {
			let n = start;
			return { nextId: () => `shape-${n++}` };
		}
		function createScene(initial = [], ids = counterIds()) {
			return Object.freeze({
				shapes: Object.freeze([...initial]),
				defaults: {
					color: DEFAULT_COLOR,
					width: 8
				},
				nextId: ids.nextId
			});
		}
		/** Kind-specific overrides; the highlighter keeps the chosen color and thickness and overrides only opacity. */
		function defaultsFor(kind, base) {
			if (kind === "highlighter") return {
				color: base.color,
				width: base.width,
				opacity: HIGHLIGHTER_OPACITY
			};
			return {
				color: base.color,
				width: base.width,
				opacity: 1
			};
		}
		function addShape(scene, draft) {
			return withShapes(scene, [...scene.shapes, {
				...draft,
				id: draft.id ?? scene.nextId()
			}]);
		}
		function removeShape(scene, id) {
			return withShapes(scene, scene.shapes.filter((shape) => shape.id !== id));
		}
		/** Swap one shape in place; the stacking order is preserved. */
		function replaceShape(scene, id, shape) {
			return withShapes(scene, scene.shapes.map((existing) => existing.id === id ? shape : existing));
		}
		function shapeOf(scene, id) {
			return scene.shapes.find((shape) => shape.id === id);
		}
		function setDefaults(scene, patch) {
			return Object.freeze({
				shapes: scene.shapes,
				defaults: {
					color: patch.color ?? scene.defaults.color,
					width: patch.width ?? scene.defaults.width
				},
				nextId: scene.nextId
			});
		}
		function withShapes(scene, shapes) {
			return Object.freeze({
				shapes: Object.freeze(shapes),
				defaults: scene.defaults,
				nextId: scene.nextId
			});
		}
		//#endregion
		//#region ../image-editor/lib/tools.js
		/** Toolbar order. `select` is a pointer tool: it has no gesture in the drawing registry. */
		const EDITOR_TOOLS = [
			"select",
			"marker",
			"highlighter",
			"arrow",
			"rect",
			"text",
			"step",
			"speech",
			"leader"
		];
		const toolRegistry = {
			marker: {
				kind: "marker",
				begin: (point, base) => freehand("marker", point, defaultsFor("marker", base))
			},
			highlighter: {
				kind: "highlighter",
				begin: (point, base) => freehand("highlighter", point, defaultsFor("highlighter", base))
			},
			arrow: {
				kind: "arrow",
				begin: (point, base) => arrow(point, defaultsFor("arrow", base))
			},
			rect: {
				kind: "rect",
				begin: (point, base) => box("rect", point, defaultsFor("rect", base))
			},
			text: {
				kind: "text",
				begin: (point, base) => text(point, defaultsFor("text", base))
			},
			step: {
				kind: "step",
				begin: (point, base) => box("step", point, defaultsFor("step", base))
			},
			speech: {
				kind: "speech",
				begin: (point, base) => speech(point, defaultsFor("speech", base))
			},
			leader: {
				kind: "leader",
				begin: (point, base) => leader(point, defaultsFor("leader", base))
			}
		};
		function freehand(kind, point, defaults) {
			const points = [point.x, point.y];
			return {
				extend: (next) => {
					points.push(next.x, next.y);
				},
				finish: () => {
					const transform = boxOf(points);
					return {
						kind,
						color: defaults.color,
						width: defaults.width,
						opacity: defaults.opacity,
						transform,
						points: toLocal(points, transform)
					};
				}
			};
		}
		function arrow(from, defaults) {
			let to = from;
			return {
				extend: (next) => {
					to = next;
				},
				finish: () => {
					const transform = boxOf([
						from.x,
						from.y,
						to.x,
						to.y
					]);
					return {
						kind: "arrow",
						color: defaults.color,
						width: defaults.width,
						opacity: defaults.opacity,
						transform,
						from: [from.x - transform.x, from.y - transform.y],
						to: [to.x - transform.x, to.y - transform.y]
					};
				}
			};
		}
		/** Drag-defined box gesture, shared by rect and step: the drag only sets the bbox; a step clamps it to the minimum badge. */
		function box(kind, origin, defaults) {
			let corner = origin;
			return {
				extend: (next) => {
					corner = next;
				},
				finish: () => ({
					kind,
					color: defaults.color,
					width: defaults.width,
					opacity: defaults.opacity,
					transform: kind === "step" ? stepBadge(origin, corner) : boxOf([
						origin.x,
						origin.y,
						corner.x,
						corner.y
					])
				})
			};
		}
		/** Step bbox clamp: a dragless press is a badge, not a degenerate box, so the diameter never drops below MIN_STEP_SIZE and the badge stays centred on the drag midpoint. */
		function stepBadge(origin, corner) {
			const w = Math.max(Math.abs(corner.x - origin.x), 36);
			const h = Math.max(Math.abs(corner.y - origin.y), 36);
			const center = {
				x: (origin.x + corner.x) / 2,
				y: (origin.y + corner.y) / 2
			};
			return {
				x: center.x - w / 2,
				y: center.y - h / 2,
				w,
				h,
				rotation: 0
			};
		}
		function text(origin, defaults) {
			let content = "";
			let fontSize = 18;
			return {
				extend: () => {},
				withText: (next, size) => {
					content = next;
					fontSize = size ?? 18;
				},
				finish: () => ({
					kind: "text",
					color: defaults.color,
					width: defaults.width,
					opacity: defaults.opacity,
					text: content,
					fontSize,
					transform: {
						x: origin.x,
						y: origin.y,
						...textExtent(content, fontSize),
						rotation: 0
					}
				})
			};
		}
		/**
		* Speech balloon gesture, mirroring `text`: the click is the tail tip, so the bbox is
		* placed above it (origin = click − (w/2, h)) and the tip is stored bbox-local at
		* (w/2, h). The box follows the text extent, so it grows with the content and font size.
		*/
		function speech(origin, defaults) {
			let content = "";
			let fontSize = 18;
			return {
				extend: () => {},
				withText: (next, size) => {
					content = next;
					fontSize = size ?? 18;
				},
				finish: () => {
					const extent = textExtent(content, fontSize);
					return {
						kind: "speech",
						color: defaults.color,
						width: defaults.width,
						opacity: defaults.opacity,
						text: content,
						fontSize,
						anchor: {
							x: extent.w / 2,
							y: extent.h
						},
						transform: {
							x: origin.x - extent.w / 2,
							y: origin.y - extent.h,
							...extent,
							rotation: 0
						}
					};
				}
			};
		}
		/**
		* Callout gesture, like `arrow`: the press pins the dot, the release pins the shelf end.
		* The label is typed after the drag by the UI, so the draft starts with empty text.
		*/
		function leader(from, defaults) {
			let to = from;
			return {
				extend: (next) => {
					to = next;
				},
				finish: () => {
					const transform = boxOf([
						from.x,
						from.y,
						to.x,
						to.y
					]);
					return {
						kind: "leader",
						color: defaults.color,
						width: defaults.width,
						opacity: defaults.opacity,
						transform,
						from: [from.x - transform.x, from.y - transform.y],
						to: [to.x - transform.x, to.y - transform.y],
						text: "",
						fontSize: 18
					};
				}
			};
		}
		function boxOf(points) {
			const xs = points.filter((_, index) => index % 2 === 0);
			const ys = points.filter((_, index) => index % 2 === 1);
			const x = Math.min(...xs);
			const y = Math.min(...ys);
			return {
				x,
				y,
				w: Math.max(...xs) - x,
				h: Math.max(...ys) - y,
				rotation: 0
			};
		}
		/** Payload slots are flat x,y pairs; even slots are x, odd slots are y. */
		function toLocal(points, origin) {
			return points.map((value, index) => value - (index % 2 === 0 ? origin.x : origin.y));
		}
		/** Smallest font size a text drag may reach. */
		const MIN_FONT_SIZE = 1;
		/**
		* Maps bbox-local payload coordinates into image space. Rotation is about the
		* bbox center, so the origin offset is folded in before the rotation.
		*/
		function localToWorld(transform, point) {
			const cx = transform.x + transform.w / 2;
			const cy = transform.y + transform.h / 2;
			const dx = point.x + transform.x - cx;
			const dy = point.y + transform.y - cy;
			return rotateVector(transform.rotation, dx, dy, cx, cy);
		}
		/** Inverse of `localToWorld`: a world point expressed in bbox-local payload coordinates. */
		function worldToLocal(transform, point) {
			const cx = transform.x + transform.w / 2;
			const cy = transform.y + transform.h / 2;
			return rotateVector(-transform.rotation, point.x - cx, point.y - cy, transform.w / 2, transform.h / 2);
		}
		function moveShape(shape, dx, dy) {
			return {
				...shape,
				transform: {
					...shape.transform,
					x: shape.transform.x + dx,
					y: shape.transform.y + dy
				}
			};
		}
		/**
		* Stretches the bbox along its own axes and keeps the bbox point *opposite* the
		* grabbed handle — the corner or edge center the drag does not touch — at the
		* world position it had before the resize. `worldDelta` is image-space, so it is
		* rotated into local axes first — otherwise dragging a handle of a rotated shape
		* would stretch the wrong axis, and without the pinned opposite point a rotated
		* shape would slide as it resized. The payload stays untouched: the renderer
		* scales it through the transform. Text is the exception — it has no stretched
		* glyphs, so the dragged axis drives the font size instead, and the bbox scaled
		* by that ratio is pinned the same way.
		*/
		function resizeShape(shape, handle, worldDelta) {
			const transform = shape.transform;
			const dx = Math.cos(transform.rotation) * worldDelta.x + Math.sin(transform.rotation) * worldDelta.y;
			const dy = -Math.sin(transform.rotation) * worldDelta.x + Math.cos(transform.rotation) * worldDelta.y;
			const anchor = localToWorld(transform, anchorSlot(handle, transform.w, transform.h));
			if (shape.kind === "text") return pinned(scaledToFont(shape, stretchedFontSize(shape, handle, dx, dy)), handle, anchor);
			return pinned({
				...shape,
				transform: stretch$1(transform, handle, dx, dy)
			}, handle, anchor);
		}
		/**
		* Text or balloon re-set to a new font size: the bbox follows the new text extent. A label
		* keeps its origin; a balloon keeps its *tip* in image space, so the box grows around the
		* tip instead of sliding. `resizeShape` re-pins the anchor afterwards.
		*/
		function withFontSize(shape, fontSize) {
			const extent = textExtent(shape.text, fontSize);
			if (shape.kind === "speech") {
				const anchor = {
					x: extent.w / 2,
					y: extent.h
				};
				const originToTip = localToWorld({
					x: 0,
					y: 0,
					w: extent.w,
					h: extent.h,
					rotation: shape.transform.rotation
				}, anchor);
				const tip = localToWorld(shape.transform, shape.anchor);
				return {
					...shape,
					fontSize,
					anchor,
					transform: {
						...shape.transform,
						w: extent.w,
						h: extent.h,
						x: tip.x - originToTip.x,
						y: tip.y - originToTip.y
					}
				};
			}
			return {
				...shape,
				fontSize,
				transform: {
					...shape.transform,
					w: extent.w,
					h: extent.h
				}
			};
		}
		function rotateShape(shape, angleDelta) {
			const rotation = normalizeAngle(shape.transform.rotation + angleDelta);
			return {
				...shape,
				transform: {
					...shape.transform,
					rotation
				}
			};
		}
		/** The eight bbox handles, a center square and the rotate handle, in world space; arrows and callouts get endpoint marks instead. */
		function handlePoints(shape, rotateGap) {
			const transform = shape.transform;
			if (shape.kind === "arrow" || shape.kind === "leader") return endpointHandles(shape);
			return handleSlots(transform.w, transform.h, rotateGap).map(([id, x, y]) => ({
				id,
				point: localToWorld(transform, {
					x,
					y
				})
			}));
		}
		/** Rotate hover glyph: a circular arrow on a dark disc, ~16px — a data URI so the bundle needs no cursor asset. */
		const ROTATE_CURSOR_GLYPH = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 0 16 16\"><circle cx=\"8\" cy=\"8\" r=\"8\" fill=\"#1A1A1A\"/><path d=\"M13 8a5 5 0 1 1-1.59-3.66\" fill=\"none\" stroke=\"#E8E8E8\" stroke-width=\"1.5\" stroke-linecap=\"round\"/><path d=\"M12.1 6.7L11.41 4.34L13.85 4.9\" fill=\"none\" stroke=\"#E8E8E8\" stroke-width=\"1.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>";
		/** Hover cursor for a handle id, fed to the canvas by the input layer: slots grab, axes resize along their own axis, the center moves the shape, rotate an inline SVG grab cursor. */
		function cursorFor(handleId) {
			if (handleId === "center") return "move";
			if (handleId === "e" || handleId === "w") return "col-resize";
			if (handleId === "n" || handleId === "s") return "row-resize";
			if (handleId === "rotate") return `url("data:image/svg+xml,${encodeURIComponent(ROTATE_CURSOR_GLYPH)}") 8 8, grab`;
			return "pointer";
		}
		/**
		* Endpoint marks of an arrow or callout, in world space, in drag order: dots on the two
		* payload ends, then the draggable center at the bbox center. The rotation never moves the
		* center — it is the pivot — so mapping it through the transform is exact even for a spun shape.
		*/
		function endpointHandles(shape) {
			const transform = shape.transform;
			return [
				{
					id: "end-start",
					point: localToWorld(transform, endpointPoint(shape.from))
				},
				{
					id: "end-end",
					point: localToWorld(transform, endpointPoint(shape.to))
				},
				{
					id: "center",
					point: localToWorld(transform, {
						x: transform.w / 2,
						y: transform.h / 2
					})
				}
			];
		}
		/**
		* Drags one endpoint of an arrow or callout onto `worldPoint`, exactly. The untouched end keeps
		* the world position it had before the drag — read through the current transform, so a rotated
		* shape stays anchored where it was drawn — and the bbox is re-normalized over both ends:
		* axis-aligned, rotation reset to 0, payload locals re-derived from the new origin. Deliberately
		* no MIN_SHAPE_SIZE clamp: dragging an end onto the other end collapses the span to zero, which
		* both kinds draw and hit as a dot.
		*/
		function editEndpoint(shape, end, worldPoint) {
			const heldWorld = localToWorld(shape.transform, endpointPoint(end === "start" ? shape.to : shape.from));
			const fromWorld = end === "start" ? worldPoint : heldWorld;
			const toWorld = end === "start" ? heldWorld : worldPoint;
			const x = Math.min(fromWorld.x, toWorld.x);
			const y = Math.min(fromWorld.y, toWorld.y);
			return {
				...shape,
				transform: {
					x,
					y,
					w: Math.max(fromWorld.x, toWorld.x) - x,
					h: Math.max(fromWorld.y, toWorld.y) - y,
					rotation: 0
				},
				from: [fromWorld.x - x, fromWorld.y - y],
				to: [toWorld.x - x, toWorld.y - y]
			};
		}
		function endpointPoint(tuple) {
			return {
				x: tuple[0],
				y: tuple[1]
			};
		}
		function handleSlots(w, h, rotateGap) {
			return [
				[
					"nw",
					0,
					0
				],
				[
					"n",
					w / 2,
					0
				],
				[
					"ne",
					w,
					0
				],
				[
					"e",
					w,
					h / 2
				],
				[
					"se",
					w,
					h
				],
				[
					"s",
					w / 2,
					h
				],
				[
					"sw",
					0,
					h
				],
				[
					"w",
					0,
					h / 2
				],
				[
					"center",
					w / 2,
					h / 2
				],
				[
					"rotate",
					w / 2,
					-rotateGap
				]
			];
		}
		/**
		* The bbox point opposite a grabbed handle: corners mirror to the far corner,
		* edges mirror to the far edge center. That point is the resize anchor.
		*/
		function anchorSlot(handle, w, h) {
			const west = handle === "nw" || handle === "w" || handle === "sw";
			const east = handle === "ne" || handle === "e" || handle === "se";
			const north = handle === "nw" || handle === "n" || handle === "ne";
			const south = handle === "sw" || handle === "s" || handle === "se";
			return {
				x: east ? 0 : west ? w : w / 2,
				y: south ? 0 : north ? h : h / 2
			};
		}
		/** Re-derives x/y so the anchor slot of the resized bbox lands back on `anchor`. */
		function pinned(shape, handle, anchor) {
			const slot = anchorSlot(handle, shape.transform.w, shape.transform.h);
			const offset = rotateVector(shape.transform.rotation, slot.x - shape.transform.w / 2, slot.y - shape.transform.h / 2, 0, 0);
			return {
				...shape,
				transform: {
					...shape.transform,
					x: anchor.x - offset.x - shape.transform.w / 2,
					y: anchor.y - offset.y - shape.transform.h / 2
				}
			};
		}
		/**
		* Text resized by a handle drag: the bbox scales by the font ratio rather than the extent
		* estimate. The renderer re-measures the drawn glyphs on every draw and writes the result
		* back into the scene, so an extent-sized bbox of a rotated label would be rewritten to the
		* measured width and drag the pinned anchor away.
		*/
		function scaledToFont(shape, fontSize) {
			const ratio = fontSize / shape.fontSize;
			return {
				...shape,
				fontSize,
				transform: {
					...shape.transform,
					w: shape.transform.w * ratio,
					h: shape.transform.h * ratio
				}
			};
		}
		function stretch$1(transform, handle, dx, dy) {
			const west = handle === "nw" || handle === "w" || handle === "sw";
			const east = handle === "ne" || handle === "e" || handle === "se";
			const north = handle === "nw" || handle === "n" || handle === "ne";
			const south = handle === "sw" || handle === "s" || handle === "se";
			return {
				...transform,
				w: Math.max(transform.w + (east ? dx : west ? -dx : 0), 4),
				h: Math.max(transform.h + (south ? dy : north ? -dy : 0), 4)
			};
		}
		/**
		* Font size implied by a handle drag: the dragged axis's stretch ratio times the
		* current size. Corner handles follow the horizontal axis, since a label grows
		* sideways with its glyphs rather than row by row.
		*/
		function stretchedFontSize(shape, handle, dx, dy) {
			const west = handle === "nw" || handle === "w" || handle === "sw";
			const north = handle === "nw" || handle === "n" || handle === "ne";
			const sideways = handle === "nw" || handle === "ne" || handle === "e" || handle === "w";
			const axis = sideways ? shape.transform.w + (west ? -dx : dx) : shape.transform.h + (north ? -dy : dy);
			const base = Math.max(sideways ? shape.transform.w : shape.transform.h, 4);
			return Math.max(Math.max(axis, 4) / base * shape.fontSize, MIN_FONT_SIZE);
		}
		function rotateVector(rotation, dx, dy, ox, oy) {
			const cos = Math.cos(rotation);
			const sin = Math.sin(rotation);
			return {
				x: ox + cos * dx - sin * dy,
				y: oy + sin * dx + cos * dy
			};
		}
		function normalizeAngle(angle) {
			const wrapped = angle % (Math.PI * 2);
			if (wrapped > Math.PI) return wrapped - Math.PI * 2;
			if (wrapped <= -Math.PI) return wrapped + Math.PI * 2;
			return wrapped;
		}
		//#endregion
		//#region ../image-editor/lib/hit.js
		/**
		* Hit test in bbox-local space: the world point is inverse-rotated first, so a
		* rotated shape is tested against its own unrotated geometry. `tolerance` is
		* what keeps zero-size shapes selectable.
		*/
		function hitShape(shape, worldPoint, tolerance) {
			if (!shapeHitInLocal(shape, worldToLocal(shape.transform, worldPoint), tolerance)) return null;
			return {
				id: shape.id,
				kind: shape.kind
			};
		}
		/** Nearest handle within `radius`, so overlapping handles resolve to one hit. */
		function hitHandle(shape, worldPoint, radius) {
			return nearest(handlePoints(shape, 24).filter((handle) => distance(handle.point, worldPoint) <= radius), worldPoint)?.id ?? null;
		}
		/** Topmost = last in the scene array. */
		function topShapeAt(shapes, worldPoint, tolerance) {
			return shapes.flatMap((shape) => {
				const hit = hitShape(shape, worldPoint, tolerance);
				return hit ? [hit] : [];
			}).at(-1) ?? null;
		}
		/**
		* Shapes a rubber band catches: intersection of axis-aligned boxes, touching edges
		* count. A rotated shape contributes the box of its rotated corners, so the rule is
		* conservative for tilted strokes — the band catches the footprint, not the stroke.
		*/
		function shapesWithin(shapes, rect) {
			const band = boundsOf(rect);
			return shapes.filter((shape) => {
				const box = boundsOf(shape.transform);
				return box.minX <= band.maxX && box.maxX >= band.minX && box.minY <= band.maxY && box.maxY >= band.minY;
			});
		}
		/** Axis-aligned world box of a transform's corners, rotation included. */
		function boundsOf(transform) {
			const corners = [
				{
					x: 0,
					y: 0
				},
				{
					x: transform.w,
					y: 0
				},
				{
					x: transform.w,
					y: transform.h
				},
				{
					x: 0,
					y: transform.h
				}
			].map((corner) => localToWorld(transform, corner));
			const xs = corners.map((corner) => corner.x);
			const ys = corners.map((corner) => corner.y);
			return {
				minX: Math.min(...xs),
				minY: Math.min(...ys),
				maxX: Math.max(...xs),
				maxY: Math.max(...ys)
			};
		}
		function shapeHitInLocal(shape, local, tolerance) {
			if (shape.kind === "arrow") {
				const from = tupleToPoint(shape.from);
				const to = tupleToPoint(shape.to);
				const dx = to.x - from.x;
				const dy = to.y - from.y;
				const length = Math.max(Math.hypot(dx, dy), 1);
				return segmentDistance({
					x: from.x - dx / length * shape.width,
					y: from.y - dy / length * shape.width
				}, to, local) <= shape.width / 2 + tolerance;
			}
			if (shape.kind === "marker" || shape.kind === "highlighter") return polylineHit(shape.points, local, Math.max(shape.width / 2, tolerance));
			if (shape.kind === "step") {
				const { w, h } = shape.transform;
				return distance({
					x: w / 2,
					y: h / 2
				}, local) <= Math.min(w, h) / 2 + tolerance;
			}
			if (shape.kind === "speech") {
				const { w, h } = shape.transform;
				const center = {
					x: w / 2,
					y: h / 2
				};
				if (w <= 0 || h <= 0) return distance(center, local) <= tolerance;
				const nx = (local.x - center.x) / (w / 2 + tolerance);
				const ny = (local.y - center.y) / (h / 2 + tolerance);
				if (nx * nx + ny * ny <= 1) return true;
				return segmentDistance(tailEdge(center, w / 2, h / 2, shape.anchor), shape.anchor, local) <= shape.width / 2 + tolerance;
			}
			if (shape.kind === "leader") {
				const dot = tupleToPoint(shape.from);
				const shelf = tupleToPoint(shape.to);
				if (distance(dot, local) <= shape.width * 1.5 + tolerance) return true;
				if (segmentDistance(dot, shelf, local) <= shape.width / 2 + tolerance) return true;
				const span = leaderShelfSpan(shape.from, shape.to);
				const extent = textExtent(shape.text, shape.fontSize);
				const inkEdge = extent.w + 12;
				const xMin = span.x1 > shelf.x ? span.x0 : span.x0 - inkEdge;
				const xMax = span.x1 > shelf.x ? span.x1 + inkEdge : span.x1;
				const yTop = span.y - extent.h / 2;
				const yBottom = span.y + extent.h / 2;
				return local.x >= xMin - tolerance && local.x <= xMax + tolerance && local.y >= yTop - tolerance && local.y <= yBottom + tolerance;
			}
			const { w, h } = shape.transform;
			return local.x >= -tolerance && local.x <= w + tolerance && local.y >= -tolerance && local.y <= h + tolerance;
		}
		/** Where the tail meets the balloon: the ellipse edge on the center→tip ray, in bbox-local space. */
		function tailEdge(center, rx, ry, anchor) {
			const dx = anchor.x - center.x;
			const dy = anchor.y - center.y;
			const length = Math.hypot(dx, dy);
			if (length === 0) return center;
			const ux = dx / length;
			const uy = dy / length;
			const t = 1 / Math.hypot(ux / rx, uy / ry);
			return {
				x: center.x + ux * t,
				y: center.y + uy * t
			};
		}
		function polylineHit(points, local, limit) {
			const segments = segmentsOf(points);
			if (segments.length === 0) return distance(tupleToPoint(points), local) <= limit;
			return segments.some(([from, to]) => segmentDistance(from, to, local) <= limit);
		}
		function segmentsOf(points) {
			return points.map((_, index) => pairAt(points, index)).filter((segment) => segment !== null);
		}
		function pairAt(points, index) {
			const x1 = points[index];
			const y1 = points[index + 1];
			const x2 = points[index + 2];
			const y2 = points[index + 3];
			if (index % 2 !== 0 || x1 === void 0 || y1 === void 0 || x2 === void 0 || y2 === void 0) return null;
			return [{
				x: x1,
				y: y1
			}, {
				x: x2,
				y: y2
			}];
		}
		function segmentDistance(from, to, point) {
			const vx = to.x - from.x;
			const vy = to.y - from.y;
			const lengthSq = vx * vx + vy * vy;
			if (lengthSq === 0) return distance(from, point);
			const t = Math.max(0, Math.min(1, ((point.x - from.x) * vx + (point.y - from.y) * vy) / lengthSq));
			return distance({
				x: from.x + t * vx,
				y: from.y + t * vy
			}, point);
		}
		function nearest(handles, point) {
			return handles.sort((a, b) => distance(a.point, point) - distance(b.point, point))[0];
		}
		function tupleToPoint(tuple) {
			return {
				x: tuple[0] ?? 0,
				y: tuple[1] ?? 0
			};
		}
		function distance(a, b) {
			return Math.hypot(a.x - b.x, a.y - b.y);
		}
		//#endregion
		//#region ../image-editor/lib/undo.js
		/** Snapshot history over immutable scenes — the scene reference itself is stored. */
		function createHistory(limit = 100) {
			const snapshots = [];
			return {
				push: (scene) => {
					if (snapshots.length >= limit) snapshots.shift();
					snapshots.push(scene);
				},
				undo: () => {
					if (snapshots.length <= 1) return null;
					snapshots.pop();
					return snapshots.at(-1) ?? null;
				},
				current: () => snapshots.at(-1) ?? null,
				canUndo: () => snapshots.length > 1
			};
		}
		//#endregion
		//#region ../image-editor/lib/view.js
		const MIN_SCALE = .1;
		/** Identity view for a viewport: the viewport's top-left maps onto the world origin at scale 1. */
		function createView(_viewport) {
			return {
				scale: 1,
				offsetX: 0,
				offsetY: 0
			};
		}
		/** Zoom around a screen point so the world point under it stays pinned, clamped to the image. */
		function zoomAt(view, screenPoint, factor, bounds) {
			const scale = clamp(view.scale * factor);
			const world = screenToWorld(view, screenPoint);
			return clampView({
				scale,
				offsetX: screenPoint.x - world.x * scale,
				offsetY: screenPoint.y - world.y * scale
			}, bounds.viewport, bounds.image);
		}
		/** Shift the view by screen-space deltas, clamped to the image. */
		function pan(view, dx, dy, bounds) {
			return clampView({
				...view,
				offsetX: view.offsetX + dx,
				offsetY: view.offsetY + dy
			}, bounds.viewport, bounds.image);
		}
		/**
		* Offsets that keep the scaled image inside the viewport, so no drag or zoom can push the
		* picture out of view. An image with no size is left unclamped.
		*/
		function clampView(view, viewport, image) {
			if (image.width <= 0 || image.height <= 0) return view;
			return {
				scale: view.scale,
				offsetX: clampAxis(view.offsetX, viewport.width, image.width * view.scale),
				offsetY: clampAxis(view.offsetY, viewport.height, image.height * view.scale)
			};
		}
		/**
		* One axis: the offset window is `[viewport - image, 0]` when the scaled image is larger
		* than the viewport (it must still cover the viewport) and `[0, viewport - image]` when it
		* is smaller (it must stay inside). Non-finite input collapses to 0 so no NaN offset can
		* leak into rendering.
		*/
		function clampAxis(offset, viewportSize, scaledSize) {
			if (!Number.isFinite(offset) || !Number.isFinite(viewportSize) || !Number.isFinite(scaledSize)) return 0;
			const edge = viewportSize - scaledSize;
			return Math.max(Math.min(edge, 0), Math.min(Math.max(edge, 0), offset));
		}
		function screenToWorld(view, screenPoint) {
			return {
				x: (screenPoint.x - view.offsetX) / view.scale,
				y: (screenPoint.y - view.offsetY) / view.scale
			};
		}
		function worldToScreen(view, point) {
			return {
				x: point.x * view.scale + view.offsetX,
				y: point.y * view.scale + view.offsetY
			};
		}
		/**
		* Pins a world point to the image rectangle `[0, image.width] x [0, image.height]` (the image
		* is drawn at the world origin). Non-finite input collapses to 0 so no NaN can leak into a
		* gesture, and an image with no size pins every point to the origin.
		*/
		function clampToWorld(point, image) {
			return {
				x: clampInsideImage(point.x, image.width),
				y: clampInsideImage(point.y, image.height)
			};
		}
		/** One axis of the image rectangle; a degenerate (non-finite or non-positive) size pins to 0. */
		function clampInsideImage(value, size) {
			if (!Number.isFinite(value) || !Number.isFinite(size) || size <= 0) return 0;
			return Math.max(0, Math.min(size, value));
		}
		/** Largest scale that still fits a world box inside the viewport, centered. */
		function fitView(viewport, worldWidth, worldHeight) {
			if (worldWidth <= 0 || worldHeight <= 0) return createView(viewport);
			const scale = clamp(Math.min(viewport.width / worldWidth, viewport.height / worldHeight));
			return {
				scale,
				offsetX: (viewport.width - worldWidth * scale) / 2,
				offsetY: (viewport.height - worldHeight * scale) / 2
			};
		}
		function clamp(scale) {
			if (!Number.isFinite(scale)) return MIN_SCALE;
			return Math.max(MIN_SCALE, Math.min(8, scale));
		}
		//#endregion
		//#region ../image-editor/lib/render.js
		const OVERLAY_COLOR = "#5B6268";
		const HANDLE_COLOR = "#1A1A1A";
		/** The white ring every bbox handle mark carries, so dark marks stay readable on dark art. */
		const HANDLE_OUTLINE = "#FFFFFF";
		const HANDLE_SIZE = 4;
		const ROTATE_SIZE = 5;
		/** Half-angle spread of a balloon tail, as a tangent: ~19°, wide enough to read at any zoom. */
		const TAIL_SPREAD = .35;
		/**
		* Draws the base image and every shape through `view`, plus the selection
		* overlay and — while a rubber band drag is running — the band itself. Every
		* selected shape gets a dashed bbox; resize, center and rotate handles appear only for a
		* lone selection, because handles on several shapes would fight each other.
		* The outline and band are stroked in `selectionColor` so the highlight follows
		* the active tool's color; the handle marks stay in `HANDLE_COLOR` with a white
		* ring for contrast against any outline color.
		* The caller owns the canvas transform: apply the DPR transform before
		* this call (`ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`) and the view is composed
		* on top of it in CSS pixels.
		*
		* Returns a new scene when the renderer measures text wider/narrower than the
		* tool's estimate, otherwise null. The caller adopts the returned scene without
		* pushing it to history — measurement is a correction, not an edit.
		*/
		function drawScene(ctx, scene, image, view, selectedIds = [], marquee, selectionColor = OVERLAY_COLOR) {
			ctx.save();
			clearCanvas(ctx);
			ctx.translate(view.offsetX, view.offsetY);
			ctx.scale(view.scale, view.scale);
			ctx.drawImage(image, 0, 0);
			const stepIds = scene.shapes.flatMap((shape) => shape.kind === "step" ? [shape.id] : []);
			const resized = scene.shapes.flatMap((shape) => {
				const measured = drawShape(ctx, shape, stepIds.indexOf(shape.id) + 1);
				return measured ? [measured] : [];
			});
			const selected = scene.shapes.filter((shape) => selectedIds.includes(shape.id));
			const only = selected.length === 1 ? selected[0] : void 0;
			selected.forEach((shape) => {
				if (shape === only && (shape.kind === "arrow" || shape.kind === "leader")) return;
				drawBbox(ctx, shape, view, selectionColor);
			});
			if (only) drawHandles(ctx, only, view);
			if (marquee) drawMarquee(ctx, marquee, view, selectionColor);
			ctx.restore();
			if (resized.length === 0) return null;
			return resized.reduce((acc, update) => replaceShape(acc, update.shape.id, {
				...update.shape,
				transform: update.transform
			}), scene);
		}
		/** DPR-aware canvas sizing: backing store in device pixels, layout in CSS pixels. */
		function resizeCanvas(canvas, cssWidth, cssHeight, dpr) {
			canvas.width = Math.round(cssWidth * dpr);
			canvas.height = Math.round(cssHeight * dpr);
			canvas.style.width = `${cssWidth}px`;
			canvas.style.height = `${cssHeight}px`;
		}
		function clearCanvas(ctx) {
			ctx.save();
			ctx.setTransform(1, 0, 0, 1, 0, 0);
			ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
			ctx.restore();
		}
		/** Draws one shape in bbox-local space; text measurement returns a corrected transform. */
		function drawShape(ctx, shape, stepDigit) {
			const transform = shape.transform;
			ctx.save();
			ctx.globalAlpha = shape.opacity;
			ctx.strokeStyle = shape.color;
			ctx.fillStyle = shape.color;
			ctx.lineWidth = shape.width;
			ctx.translate(transform.x + transform.w / 2, transform.y + transform.h / 2);
			ctx.rotate(transform.rotation);
			ctx.translate(-transform.w / 2, -transform.h / 2);
			if (shape.kind === "rect") drawRect(ctx, shape);
			else if (shape.kind === "step") drawStep(ctx, shape, stepDigit);
			else if (shape.kind === "speech") drawSpeech(ctx, shape);
			else if (shape.kind === "leader") drawLeader(ctx, shape);
			else if (shape.kind === "text") return drawText(ctx, shape);
			else drawStroke(ctx, shape);
			ctx.restore();
			return null;
		}
		/**
		* Step-style outline for rect, arrow and leader: the shape's geometry stroked white at
		* width + 4 carrying the badge's dark shadow, before its colored pass. `ctx.restore` is a
		* no-op in the unit fake ctx, so the reset below — not a restore — is what keeps the colored
		* pass shadowless; a real ctx lands on the same state either way.
		*/
		function haloPass(ctx, shape, paint) {
			ctx.shadowColor = "rgba(26,26,26,0.35)";
			ctx.shadowBlur = Math.max(4, shape.width);
			ctx.strokeStyle = "#ffffff";
			ctx.lineWidth = shape.width + 4;
			paint();
			ctx.shadowBlur = 0;
			ctx.strokeStyle = shape.color;
			ctx.lineWidth = shape.width;
		}
		function drawRect(ctx, shape) {
			haloPass(ctx, shape, () => ctx.strokeRect(0, 0, shape.transform.w, shape.transform.h));
			if (shape.fill) {
				ctx.fillStyle = shape.fill;
				ctx.fillRect(0, 0, shape.transform.w, shape.transform.h);
				ctx.fillStyle = shape.color;
			}
			ctx.strokeRect(0, 0, shape.transform.w, shape.transform.h);
		}
		/**
		* Step badge: the circle inscribed in the bbox, filled in the shape color, edged in
		* white and shadowed. `ctx.save`/`restore` scopes the shadow, so the digit paints
		* without one. `digit` is the shape's position among the scene's steps. The digit ink
		* follows the badge fill's luminance: dark ink on a light fill, white otherwise, so a
		* white badge no longer carries white-on-white digits.
		*/
		function drawStep(ctx, shape, digit) {
			const { w, h } = shape.transform;
			const radius = Math.min(w, h) / 2;
			const center = {
				x: w / 2,
				y: h / 2
			};
			ctx.save();
			ctx.shadowColor = "rgba(26, 26, 26, 0.35)";
			ctx.shadowBlur = Math.max(4, radius / 2);
			ctx.beginPath();
			ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
			ctx.fillStyle = shape.color;
			ctx.fill();
			ctx.strokeStyle = "#FFFFFF";
			ctx.stroke();
			ctx.restore();
			ctx.fillStyle = isLightHex(shape.color) ? "#1a1a1a" : "#FFFFFF";
			ctx.font = `${Math.min(w, h) * .5}px sans-serif`;
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.fillText(String(digit), center.x, center.y);
		}
		/**
		* Relative luminance of a `#rrggbb` fill, sRGB-linearized per channel: light enough
		* (L > 0.55) that white digit ink would vanish against it. A color that is not a
		* 6-digit hex lands on NaN and stays dark, keeping the white digit.
		*/
		function isLightHex(hex) {
			const channel = (offset) => {
				const c = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
				return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
			};
			return .2126 * channel(1) + .7152 * channel(3) + .0722 * channel(5) > .55;
		}
		/**
		* Speech balloon: the ellipse filling the bbox, painted in the shape color and edged in
		* white like a step badge, plus a two-line tail converging on the tip — the tip may sit
		* outside the bbox, so the tail is stroked from the ellipse edge to it. The label is
		* painted white around the bbox center. The balloon is never measured: its bbox is the
		* shape, so `drawShape` reports no correction for it.
		*/
		function drawSpeech(ctx, shape) {
			const { w, h } = shape.transform;
			const center = {
				x: w / 2,
				y: h / 2
			};
			ctx.beginPath();
			ctx.ellipse(center.x, center.y, w / 2, h / 2, 0, 0, Math.PI * 2);
			ctx.fillStyle = shape.color;
			ctx.fill();
			ctx.strokeStyle = "#FFFFFF";
			ctx.stroke();
			ctx.strokeStyle = shape.color;
			ctx.beginPath();
			tailEdges(center, w / 2, h / 2, shape.anchor).forEach((edge) => {
				ctx.moveTo(edge.x, edge.y);
				ctx.lineTo(shape.anchor.x, shape.anchor.y);
			});
			ctx.stroke();
			ctx.fillStyle = "#FFFFFF";
			ctx.font = `${shape.fontSize}px sans-serif`;
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			const lines = shape.text.split("\n");
			lines.forEach((line, index) => {
				ctx.fillText(line, center.x, center.y + (index - (lines.length - 1) / 2) * shape.fontSize * LINE_HEIGHT);
			});
		}
		/**
		* Callout: a filled dot at `from` (thicker than the shaft), a shaft stroked to `to`, a fixed-length
		* horizontal shelf running from `to` away from the shaft and the label in the shape's own color
		* past the shelf's far tip — starting `LEADER_LABEL_GAP` beyond it, aligned outward, vertically
		* centered on the shelf line, so the label never overlaps the shelf's ink — ink, not a badge,
		* so unlike the balloon nothing is painted
		* white. Endpoints are drawn as authored: the bbox transform stretches the whole callout on resize,
		* so hit and render keep agreeing on the same dot, shaft and shelf. Never measured — the box is the
		* shaft geometry, so `drawShape` reports no correction.
		*/
		function drawLeader(ctx, shape) {
			const from = {
				x: shape.from[0],
				y: shape.from[1]
			};
			const to = {
				x: shape.to[0],
				y: shape.to[1]
			};
			const span = leaderShelfSpan(shape.from, shape.to);
			haloPass(ctx, shape, () => {
				ctx.beginPath();
				ctx.arc(from.x, from.y, shape.width * LEADER_DOT_RADIUS_FACTOR, 0, Math.PI * 2);
				ctx.stroke();
				ctx.beginPath();
				ctx.moveTo(from.x, from.y);
				ctx.lineTo(to.x, to.y);
				ctx.stroke();
				ctx.beginPath();
				ctx.moveTo(span.x0, span.y);
				ctx.lineTo(span.x1, span.y);
				ctx.stroke();
			});
			ctx.beginPath();
			ctx.arc(from.x, from.y, shape.width * LEADER_DOT_RADIUS_FACTOR, 0, Math.PI * 2);
			ctx.fill();
			ctx.beginPath();
			ctx.moveTo(from.x, from.y);
			ctx.lineTo(to.x, to.y);
			ctx.stroke();
			ctx.beginPath();
			ctx.moveTo(span.x0, span.y);
			ctx.lineTo(span.x1, span.y);
			ctx.stroke();
			ctx.font = `${shape.fontSize}px sans-serif`;
			ctx.textBaseline = "top";
			const anchor = span.x1 > to.x ? {
				x: span.x1 + 12,
				textAlign: "left"
			} : {
				x: span.x0 - 12,
				textAlign: "right"
			};
			ctx.textAlign = anchor.textAlign;
			const lines = shape.text.split("\n");
			const band = textExtent(shape.text, shape.fontSize).h;
			const topY = span.y - band / 2;
			lines.forEach((line, index) => ctx.fillText(line, anchor.x, topY + index * shape.fontSize * LINE_HEIGHT));
		}
		/**
		* The two ellipse-edge points the tail runs to, spread symmetrically around the
		* center→tip ray. A degenerate balloon or a tip at the center has no tail.
		*/
		function tailEdges(center, rx, ry, anchor) {
			if (rx <= 0 || ry <= 0) return [];
			const dx = anchor.x - center.x;
			const dy = anchor.y - center.y;
			const length = Math.hypot(dx, dy);
			if (length === 0) return [];
			const ux = dx / length;
			const uy = dy / length;
			return [1, -1].flatMap((side) => {
				const sx = ux - side * uy * TAIL_SPREAD;
				const sy = uy + side * ux * TAIL_SPREAD;
				const k = 1 / Math.hypot(sx / rx, sy / ry);
				return [{
					x: center.x + sx * k,
					y: center.y + sy * k
				}];
			});
		}
		/**
		* One fillText per line, stacked by the line height. A label's bbox is fully
		* determined by its drawn text, so both axes are corrected: width from the
		* widest measured line, height from the line count.
		*/
		function drawText(ctx, shape) {
			ctx.font = `${shape.fontSize}px sans-serif`;
			ctx.textBaseline = "top";
			const lines = shape.text.split("\n");
			lines.forEach((line, index) => ctx.fillText(line, 0, index * shape.fontSize * LINE_HEIGHT));
			const width = lines.reduce((widest, current) => Math.max(widest, ctx.measureText(current).width), 0);
			const height = lines.length * shape.fontSize * LINE_HEIGHT;
			ctx.restore();
			if (width === shape.transform.w && height === shape.transform.h) return null;
			return {
				shape,
				transform: {
					...shape.transform,
					w: width,
					h: height
				}
			};
		}
		/**
		* Marker/highlighter polylines and arrows stretch their payload through the
		* current bbox: payloads were authored at the bbox's original size, so the
		* payload extent is normalized into the bbox before stroking.
		*/
		function drawStroke(ctx, shape) {
			ctx.lineCap = "round";
			ctx.lineJoin = "round";
			const coords = stretch(shape.kind === "arrow" ? [shape.from, shape.to] : pairsOf(shape.points), shape.transform);
			if (shape.kind === "arrow") haloPass(ctx, shape, () => {
				strokePolyline(ctx, coords);
				arrowHeadPath(ctx, coords.at(-1) ?? [0, 0], coords[0] ?? [0, 0], shape.width);
				ctx.stroke();
			});
			strokePolyline(ctx, coords);
			if (shape.kind === "arrow") {
				arrowHeadPath(ctx, coords.at(-1) ?? [0, 0], coords[0] ?? [0, 0], shape.width);
				ctx.fill();
			}
		}
		/** Round-cap polyline through the stretched coordinates, stroked as it stands. */
		function strokePolyline(ctx, coords) {
			ctx.beginPath();
			coords.forEach(([x, y], index) => index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
			ctx.stroke();
		}
		/**
		* The head triangle as a path only — stroked white for the halo, filled in color afterwards.
		* The caller passes the drag origin as `to`, so the head points at the pointerdown end.
		*/
		function arrowHeadPath(ctx, from, to, width) {
			const dx = to[0] - from[0];
			const dy = to[1] - from[1];
			const length = Math.max(Math.hypot(dx, dy), 1);
			const ux = dx / length;
			const uy = dy / length;
			const tipX = to[0] + ux * width;
			const tipY = to[1] + uy * width;
			const baseX = tipX - ux * width * 3;
			const baseY = tipY - uy * width * 3;
			ctx.beginPath();
			ctx.moveTo(tipX, tipY);
			ctx.lineTo(baseX - uy * width * 2, baseY + ux * width * 2);
			ctx.lineTo(baseX + uy * width * 2, baseY - ux * width * 2);
			ctx.closePath();
		}
		function stretch(coords, transform) {
			const xs = coords.map(([x]) => x);
			const ys = coords.map(([, y]) => y);
			const spanX = Math.max(...xs) - Math.min(...xs);
			const spanY = Math.max(...ys) - Math.min(...ys);
			const sx = spanX > 0 ? transform.w / spanX : 1;
			const sy = spanY > 0 ? transform.h / spanY : 1;
			return coords.map(([x, y]) => [x * sx, y * sy]);
		}
		/** Flat x,y payload slots → coordinate pairs; a dangling odd slot pairs with 0. */
		function pairsOf(points) {
			const xs = points.filter((_, index) => index % 2 === 0);
			const ys = points.filter((_, index) => index % 2 === 1);
			return xs.map((x, index) => [x, ys[index] ?? 0]);
		}
		/** Dashed bbox of a selected shape, following its rotation and the selection color. */
		function drawBbox(ctx, shape, view, color) {
			const corners = [
				{
					x: 0,
					y: 0
				},
				{
					x: shape.transform.w,
					y: 0
				},
				{
					x: shape.transform.w,
					y: shape.transform.h
				},
				{
					x: 0,
					y: shape.transform.h
				}
			].map((corner) => localToWorld(shape.transform, corner));
			ctx.save();
			overlayStyle(ctx, view, color);
			ctx.beginPath();
			corners.forEach((corner, index) => index === 0 ? ctx.moveTo(corner.x, corner.y) : ctx.lineTo(corner.x, corner.y));
			ctx.closePath();
			ctx.stroke();
			ctx.restore();
		}
		/** Handles for a lone selection: outlined slot circles, an outlined center square and an outlined rotate circle, or bare endpoint marks for an arrow or callout. */
		function drawHandles(ctx, shape, view) {
			ctx.save();
			ctx.fillStyle = HANDLE_COLOR;
			const radius = HANDLE_SIZE / view.scale;
			if (shape.kind === "arrow" || shape.kind === "leader") {
				handlePoints(shape, 24).forEach((handle) => {
					if (handle.id === "center") {
						ctx.fillRect(handle.point.x - radius, handle.point.y - radius, radius * 2, radius * 2);
						return;
					}
					ctx.beginPath();
					ctx.arc(handle.point.x, handle.point.y, radius, 0, Math.PI * 2);
					ctx.fill();
				});
				ctx.restore();
				return;
			}
			ctx.strokeStyle = HANDLE_OUTLINE;
			ctx.lineWidth = 1 / view.scale;
			handlePoints(shape, 24).forEach((handle) => {
				if (handle.id === "center") {
					ctx.fillRect(handle.point.x - radius, handle.point.y - radius, radius * 2, radius * 2);
					ctx.strokeRect(handle.point.x - radius, handle.point.y - radius, radius * 2, radius * 2);
					return;
				}
				ctx.beginPath();
				ctx.arc(handle.point.x, handle.point.y, (handle.id === "rotate" ? ROTATE_SIZE : HANDLE_SIZE) / view.scale, 0, Math.PI * 2);
				ctx.fill();
				ctx.stroke();
			});
			ctx.restore();
		}
		/** The live rubber band, in world space, dashed like the selection bbox. */
		function drawMarquee(ctx, rect, view, color) {
			ctx.save();
			overlayStyle(ctx, view, color);
			ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
			ctx.restore();
		}
		/** Thin dashed overlay stroke, sized in world units so it stays hairline at any zoom. */
		function overlayStyle(ctx, view, color) {
			ctx.strokeStyle = color;
			ctx.lineWidth = 1 / view.scale;
			ctx.setLineDash([6 / view.scale, 4 / view.scale]);
		}
		//#endregion
		//#region ../image-editor/lib/export.js
		/**
		* Exports the annotated image at its natural size: a canvas kept out of the DOM
		* with a view that fits exactly (scale 1, offset 0), independent of live zoom/pan.
		* `toBlob` on an HTMLCanvasElement is the encoding path the browser type libs
		* expose; an OffscreenCanvas would need extra plumbing for the same result.
		*/
		async function renderPng(image, scene) {
			const canvas = document.createElement("canvas");
			canvas.width = image.naturalWidth;
			canvas.height = image.naturalHeight;
			const ctx = canvas.getContext("2d");
			if (!ctx) throw new Error("2d canvas context unavailable");
			drawScene(ctx, scene, image, {
				scale: 1,
				offsetX: 0,
				offsetY: 0
			});
			return new Promise((resolve, reject) => {
				canvas.toBlob((blob) => {
					if (blob) resolve(blob);
					else reject(/* @__PURE__ */ new Error("png encoding failed"));
				}, "image/png");
			});
		}
		//#endregion
		//#region ../image-editor/lib/input.js
		const PRIMARY_BUTTON = 0;
		const PAN_BUTTON = 1;
		const HANDLE_HIT_PX = 12;
		const SHAPE_HIT_PX = 8;
		const WHEEL_ZOOM_BASE = 1.2;
		/**
		* Wires pointer/wheel/keyboard gestures onto the canvas. All math happens in the
		* pure modules; this layer only translates events into canvas-local screen and
		* world points and routes them to the api. Returns the detach function.
		*/
		function attachInput(canvas, api) {
			let mode = "none";
			/** Pointerdown position in canvas-local screen pixels; pan moves by screen deltas. */
			let origin = {
				x: 0,
				y: 0
			};
			/** View captured at pointerdown; every pan step is measured against it, never against the view it just moved. */
			let panBase = null;
			let gesture = null;
			/** Shapes captured at pointerdown; a multi-selection drags all of them with one delta. */
			let dragBases = [];
			let handleId = null;
			/** Which payload endpoint the current endpoint drag moves; set when a dot is grabbed. */
			let endpointEnd = null;
			let anchor = null;
			let previewId = null;
			let dragged = false;
			/** Shape a Ctrl press landed on while it was already selected; dropped when the press never dragged. */
			let pressToggle = null;
			function onPointerDown(event) {
				const screen = screenPoint(event);
				origin = screen;
				const world = screenToWorld(api.view(), screen);
				canvas.setPointerCapture(event.pointerId);
				if (event.button === PAN_BUTTON) {
					startPan();
					return;
				}
				if (event.button !== PRIMARY_BUTTON) return;
				const tool = api.tool();
				const modifier = event.ctrlKey || event.metaKey;
				const selectedIds = api.selectedIds();
				const only = selectedIds.length === 1 ? selectedIds[0] : void 0;
				const selected = only ? shapeOf(api.scene(), only) : void 0;
				const handle = selected ? hitHandle(selected, world, HANDLE_HIT_PX / api.view().scale) : null;
				if (selected && handle && handleGrabbable(selected, handle, world)) {
					pressToggle = tool !== "select" && modifier ? selected.id : null;
					if (handle === "end-start" || handle === "end-end") {
						mode = "endpoint";
						endpointEnd = handle === "end-start" ? "start" : "end";
						dragBases = [selected];
						return;
					}
					if (handle === "center") {
						mode = "move";
						dragBases = [selected];
						return;
					}
					mode = handle === "rotate" ? "rotate" : "resize";
					handleId = handle === "rotate" ? null : handle;
					dragBases = [selected];
					return;
				}
				const hit = topShapeAt(api.scene().shapes, world, SHAPE_HIT_PX / api.view().scale);
				if (hit && (selectedIds.includes(hit.id) || pickingAllowed(tool, modifier))) {
					mode = "move";
					const ids = pickedIds(tool, selectedIds, hit.id);
					pressToggle = tool !== "select" && modifier && selectedIds.includes(hit.id) ? hit.id : null;
					api.select(ids);
					dragBases = api.scene().shapes.filter((shape) => ids.includes(shape.id));
					return;
				}
				if (tool === "select") {
					const image = api.viewBounds().image;
					if (!(world.x >= 0 && world.x <= image.width && world.y >= 0 && world.y <= image.height)) return;
					mode = "marquee";
					api.marquee(dragRect(world));
					return;
				}
				if (tool) {
					const image = api.viewBounds().image;
					if (!(world.x >= 0 && world.x <= image.width && world.y >= 0 && world.y <= image.height)) return;
					api.select([]);
					const pinned = clampToWorld(world, image);
					if (tool === "text" || tool === "speech") {
						mode = "text";
						anchor = pinned;
						return;
					}
					mode = "draw";
					gesture = toolRegistry[tool].begin(pinned, api.defaults());
					previewId = api.scene().nextId();
					api.preview(addShape(api.scene(), {
						...gesture.finish(),
						id: previewId
					}));
					return;
				}
				startPan();
			}
			function onPointerMove(event) {
				if (mode === "none") {
					hoverCursor(screenPoint(event));
					return;
				}
				if (mode === "pan") {
					if (!panBase) return;
					const screen = screenPoint(event);
					api.setView(pan(panBase, screen.x - origin.x, screen.y - origin.y, api.viewBounds()));
					return;
				}
				const world = screenToWorld(api.view(), screenPoint(event));
				if (mode === "draw") {
					gesture?.extend(clampToWorld(world, api.viewBounds().image));
					if (gesture && previewId) api.preview(replaceShape(api.scene(), previewId, {
						...gesture.finish(),
						id: previewId
					}));
					return;
				}
				if (mode === "marquee") {
					api.marquee(dragRect(world));
					return;
				}
				if (mode === "text" || dragBases.length === 0) return;
				dragged = true;
				api.preview(dragBases.reduce((acc, shape) => replaceShape(acc, shape.id, draggedShape(shape, world)), api.scene()));
			}
			function onPointerUp(event) {
				canvas.releasePointerCapture(event.pointerId);
				if (mode === "draw" && gesture) {
					api.commit(api.scene());
					const drawn = previewId ? shapeOf(api.scene(), previewId) : void 0;
					if (drawn?.kind === "leader") api.editText(localToWorld(drawn.transform, {
						x: drawn.to[0],
						y: drawn.to[1]
					}), drawn.id);
				}
				if (mode === "text" && anchor) api.editText(anchor);
				if (mode === "marquee") {
					api.marquee(null);
					const band = dragRect(screenToWorld(api.view(), screenPoint(event)));
					api.select(shapesWithin(api.scene().shapes, band).map((shape) => shape.id));
				}
				if ((mode === "move" || mode === "resize" || mode === "rotate" || mode === "endpoint") && dragged) api.commit(api.scene());
				if (pressToggle && !dragged) api.select(api.selectedIds().filter((id) => id !== pressToggle));
				mode = "none";
				gesture = null;
				dragBases = [];
				handleId = null;
				endpointEnd = null;
				anchor = null;
				previewId = null;
				dragged = false;
				panBase = null;
				pressToggle = null;
				api.setCursor("");
			}
			function onWheel(event) {
				event.preventDefault();
				api.setView(zoomAt(api.view(), screenPoint(event), Math.pow(WHEEL_ZOOM_BASE, -event.deltaY / 100), api.viewBounds()));
				if (panBase) panBase = api.view();
			}
			function onKeyDown(event) {
				if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
				if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
					event.preventDefault();
					api.undo();
					return;
				}
				if (event.key === "Delete" || event.key === "Backspace") {
					const ids = api.selectedIds();
					if (ids.length === 0) return;
					api.commit(ids.reduce((acc, id) => removeShape(acc, id), api.scene()));
					api.select([]);
					return;
				}
				if (event.key === "Escape") api.select([]);
			}
			/** Opens the label or balloon under the pointer for editing, keeping its id so the commit replaces it. */
			function onDoubleClick(event) {
				if (!pickingAllowed(api.tool(), event.ctrlKey || event.metaKey)) return;
				const hit = topShapeAt(api.scene().shapes, screenToWorld(api.view(), screenPoint(event)), SHAPE_HIT_PX / api.view().scale);
				if (!hit) return;
				const label = shapeOf(api.scene(), hit.id);
				if (label?.kind !== "text" && label?.kind !== "speech" && label?.kind !== "leader") return;
				const labelAnchor = label.kind === "leader" ? {
					x: label.to[0],
					y: label.to[1]
				} : {
					x: 0,
					y: 0
				};
				api.select([hit.id]);
				api.editText(localToWorld(label.transform, labelAnchor), hit.id);
			}
			canvas.addEventListener("pointerdown", onPointerDown);
			canvas.addEventListener("pointermove", onPointerMove);
			canvas.addEventListener("pointerup", onPointerUp);
			canvas.addEventListener("dblclick", onDoubleClick);
			canvas.addEventListener("wheel", onWheel, { passive: false });
			window.addEventListener("keydown", onKeyDown);
			return () => {
				canvas.removeEventListener("pointerdown", onPointerDown);
				canvas.removeEventListener("pointermove", onPointerMove);
				canvas.removeEventListener("pointerup", onPointerUp);
				canvas.removeEventListener("dblclick", onDoubleClick);
				canvas.removeEventListener("wheel", onWheel);
				window.removeEventListener("keydown", onKeyDown);
			};
			function screenPoint(event) {
				const rect = canvas.getBoundingClientRect();
				return {
					x: event.clientX - rect.left,
					y: event.clientY - rect.top
				};
			}
			/** Pan measures every move against the view captured here, so deltas never accumulate. */
			function startPan() {
				mode = "pan";
				panBase = api.view();
			}
			/** Drag rect in world space, normalized so any drag direction yields a positive box. */
			function dragRect(now) {
				const start = screenToWorld(api.view(), origin);
				return {
					x: Math.min(start.x, now.x),
					y: Math.min(start.y, now.y),
					w: Math.abs(now.x - start.x),
					h: Math.abs(now.y - start.y),
					rotation: 0
				};
			}
			/** World-space drag applied to the shape captured at pointerdown. */
			function draggedShape(base, world) {
				if (mode === "endpoint" && endpointEnd && (base.kind === "arrow" || base.kind === "leader")) return editEndpoint(base, endpointEnd, world);
				const start = screenToWorld(api.view(), origin);
				const dx = world.x - start.x;
				const dy = world.y - start.y;
				if (mode === "rotate") {
					const cx = base.transform.x + base.transform.w / 2;
					const cy = base.transform.y + base.transform.h / 2;
					return rotateShape(base, Math.atan2(world.y - cy, world.x - cx) - Math.atan2(start.y - cy, start.x - cx));
				}
				if (mode === "resize" && handleId) return resizeShape(base, handleId, {
					x: dx,
					y: dy
				});
				return moveShape(base, dx, dy);
			}
			/**
			* Edge handles (n/s/e/w) sit on the bbox sides, so a shape with no height — a perfectly
			* horizontal arrow — has them exactly on its stroke. There the stroke wins: an edge
			* handle is grabbed only when the pointer misses the stroke, otherwise grabbing the
			* shaft would resize (the MIN_SHAPE_SIZE clamp shifts the bbox) instead of move.
			* Corner handles, the rotate handle and the endpoint marks keep grab priority: the dots sit
			* on the payload ends and the center square on the shaft, so pressing them must edit or
			* translate, never drag the shape as a stroke.
			*/
			function handleGrabbable(shape, handle, world) {
				if (handle === "n" || handle === "s" || handle === "e" || handle === "w") return hitShape(shape, world, SHAPE_HIT_PX / api.view().scale) === null;
				return true;
			}
			/** Hover cursor for a lone selection: the handle under the pointer paints its own cursor, any other idle point the plain default. */
			function hoverCursor(screen) {
				const ids = api.selectedIds();
				const only = ids.length === 1 ? ids[0] : void 0;
				const selected = only ? shapeOf(api.scene(), only) : void 0;
				const handle = selected ? hitHandle(selected, screenToWorld(api.view(), screen), HANDLE_HIT_PX / api.view().scale) : null;
				api.setCursor(handle === null ? "" : cursorFor(handle));
			}
		}
		/**
		* Picking a shape that is not in the selection needs select active or Ctrl/Cmd held. Every other
		* tool paints instead, so a gesture can cross shapes that are already drawn.
		*/
		function pickingAllowed(tool, modifier) {
			if (tool === "select") return true;
			return modifier;
		}
		/** Selection after a shape press: select replaces it, a Ctrl press with a drawing tool adds the shape. */
		function pickedIds(tool, selectedIds, hitId) {
			if (tool !== "select") return selectedIds.includes(hitId) ? selectedIds : [...selectedIds, hitId];
			return selectedIds.includes(hitId) ? selectedIds : [hitId];
		}
		//#endregion
		//#region ../image-editor/lib/editor.js
		/** Distance from a label's top edge (or the editing field) up to its font-size button. */
		const TEXT_SIZE_BUTTON_GAP = 34;
		const EDITOR_STYLE = `
.ie-root { display: flex; flex-direction: column; height: 100%; font: 13px ui-sans-serif, system-ui, sans-serif; color: #1a1a1a; background: #f7f7f8; }
.ie-toolbar { position: relative; display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px; padding: 8px; background: #ffffff; border-bottom: 1px solid #d8dbe0; }
.ie-btn { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; padding: 0; border: 1px solid #c9ced6; border-radius: 6px; background: #ffffff; color: #1a1a1a; font: inherit; cursor: pointer; }
.ie-btn[data-active="true"] { border-color: #1a1a1a; background: #1a1a1a; color: #ffffff; }
.ie-swatch { width: 22px; height: 22px; padding: 0; border: 1px solid #c9ced6; border-radius: 6px; cursor: pointer; }
.ie-swatch[data-active="true"] { outline: 2px solid #1a1a1a; outline-offset: 1px; }
.ie-sep { width: 1px; height: 20px; background: #d8dbe0; }
.ie-popover { position: absolute; top: 100%; z-index: 10; display: flex; gap: 6px; padding: 6px; background: #ffffff; border: 1px solid #c9ced6; border-radius: 6px; box-shadow: 0 4px 12px rgba(26, 26, 26, 0.15); }
.ie-popover[hidden] { display: none; }
.ie-stage { position: relative; flex: 1; min-height: 0; overflow: hidden; background: #e8eaed; }
.ie-canvas { display: block; width: 100%; height: 100%; touch-action: none; }
/* The field's line-height mirrors LINE_HEIGHT so typed lines stack exactly as the canvas draws them. */
.ie-text-input { position: absolute; border: 1px solid #1a1a1a; border-radius: 4px; background: #ffffff; font: inherit; padding: 2px 4px; resize: none; overflow: hidden; line-height: 1.5; }
.ie-size-button { position: absolute; z-index: 10; height: 24px; padding: 2px 8px; border: 1px solid #c9ced6; border-radius: 6px; background: #ffffff; color: #1a1a1a; font: inherit; cursor: pointer; }
.ie-size-button[hidden] { display: none; }
.ie-status { padding: 6px 8px; background: #ffffff; border-top: 1px solid #d8dbe0; color: #5b6268; }
`;
		function iconSvg(paths) {
			return `<svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
		}
		const TOOL_ICONS = {
			select: {
				label: "Select",
				icon: iconSvg("<path d=\"M4.5 2.5 4.5 14.5 8 11.5 10.75 15.5 12.75 14.25 10 10 15 10Z\"/>")
			},
			marker: {
				label: "Marker",
				icon: iconSvg("<path d=\"M2.5 15.5 4 11 10.5 4.5 13.5 7.5 7 14.5 2.5 15.5Z\"/><path d=\"M8.5 6.5 11 10.5\"/>")
			},
			highlighter: {
				label: "Highlighter",
				icon: iconSvg("<path d=\"M11.5 4 14.5 7\"/><path d=\"M11 5.5 6 10.5 4 11 4.5 9 9.5 3.5Z\"/>")
			},
			arrow: {
				label: "Arrow",
				icon: iconSvg("<path d=\"M12.75 5.25 5.25 12.75\"/><path d=\"M5.25 5.25 12.75 5.25 12.75 12.75\"/>")
			},
			rect: {
				label: "Rectangle",
				icon: iconSvg("<rect x=\"3.5\" y=\"4.5\" width=\"11\" height=\"9\" rx=\"1.5\"/>")
			},
			text: {
				label: "Text",
				icon: iconSvg("<path d=\"M3 5.25 3 3 15 3 15 5.25\"/><path d=\"M9 3 9 15\"/><path d=\"M6.75 15 11.25 15\"/>")
			},
			step: {
				label: "Step",
				icon: iconSvg("<circle cx=\"9\" cy=\"9\" r=\"6\"/><path d=\"M8.25 6.75 9.75 5.25V11.25\"/>")
			},
			speech: {
				label: "Speech balloon",
				icon: iconSvg("<ellipse cx=\"9.5\" cy=\"7.5\" rx=\"5.5\" ry=\"4\"/><path d=\"M6.4 10.6 4.5 15.5\"/><path d=\"M9.3 11.4 4.5 15.5\"/>")
			},
			leader: {
				label: "Callout",
				icon: iconSvg("<circle cx=\"4.5\" cy=\"14\" r=\"2.25\"/><path d=\"M4.5 14 11.5 6.5\"/><path d=\"M8.5 6.5H14.5\"/>")
			}
		};
		const UNDO_ICON = iconSvg("<path d=\"M6.75 9.75 3 6 6.75 2.25\"/><path d=\"M3 6h7.875v2.25\"/><path d=\"M10.875 8.25a3.375 3.375 0 0 1 3.375 3.375a3.375 3.375 0 0 1-3.375 3.375H6.75\"/>");
		const RESET_ICON = iconSvg("<path d=\"M3.5 6.5V3.5H7\"/><path d=\"M14.5 6.5V3.5H11\"/><path d=\"M3.5 11.5v3.5H7\"/><path d=\"M14.5 11.5v3.5H11\"/>");
		const SAVE_ICON = iconSvg("<path d=\"M14.25 15.75H3.75a1.5 1.5 0 0 1-1.5-1.5V3.75a1.5 1.5 0 0 1 1.5-1.5h8.25l3.75 3.75v8.25a1.5 1.5 0 0 1-1.5 1.5Z\"/><path d=\"M12.75 15.75V9.75H5.25V15.75\"/><path d=\"M5.25 2.25V6H11.25\"/>");
		const CANCEL_ICON = iconSvg("<path d=\"M4.5 4.5 13.5 13.5\"/><path d=\"M13.5 4.5 4.5 13.5\"/>");
		function widthGlyph(px) {
			return `<svg viewBox="0 0 18 18" width="16" height="16" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><line x1="3" y1="9" x2="15" y2="9" stroke-width="${px}"/></svg>`;
		}
		/** Mounts the editor into `container` and returns the controller. */
		function mountImageEditor(container, options) {
			const style = document.createElement("style");
			style.textContent = EDITOR_STYLE;
			document.head.appendChild(style);
			const root = document.createElement("div");
			root.className = "ie-root";
			const toolbar = document.createElement("div");
			toolbar.className = "ie-toolbar";
			toolbar.setAttribute("role", "toolbar");
			const stage = document.createElement("div");
			stage.className = "ie-stage";
			const canvas = document.createElement("canvas");
			canvas.className = "ie-canvas";
			canvas.dataset.testid = "editor-canvas";
			const status = document.createElement("div");
			status.className = "ie-status";
			status.dataset.testid = "editor-status";
			stage.appendChild(canvas);
			root.appendChild(toolbar);
			root.appendChild(stage);
			root.appendChild(status);
			container.appendChild(root);
			let scene = createScene();
			let view = createView({
				width: canvas.clientWidth,
				height: canvas.clientHeight
			});
			let tool = "marker";
			let selectedIds = [];
			/** Per-tool remembered colors; live UI state, deliberately outside the undoable scene. */
			const colors = { ...TOOL_DEFAULT_COLORS };
			/** Per-tool remembered thicknesses, same live UI state as the colors. */
			const widths = { ...TOOL_DEFAULT_WIDTHS };
			/** Rubber band mid-drag; null once the gesture ends. */
			let marquee = null;
			/** Editing field for a new or existing label; Ctrl+Enter inserts a line inside it. */
			let textInput = null;
			/** Font-size button that sits above the editing field, created with the field. */
			let textSizeButton = null;
			/** Id of the label being edited, or null when the field writes a new one. */
			let editingId = null;
			/** Font size the field is writing at; the palette rewrites it for the whole field. */
			let editingFontSize = 18;
			const history = createHistory();
			history.push(scene);
			const objectUrl = URL.createObjectURL(options.image);
			const img = new Image();
			const imageReady = new Promise((resolve) => {
				img.onload = () => {
					fitToViewport();
					resolve();
				};
				img.onerror = () => {
					status.textContent = "image failed to load";
					resolve();
				};
				img.src = objectUrl;
			});
			const detachInput = attachInput(canvas, inputApi());
			function redraw() {
				resizeCanvas(canvas, canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1);
				const ctx = canvas.getContext("2d");
				if (!ctx) return;
				ctx.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0);
				const measured = drawScene(ctx, scene, img, view, selectedIds, marquee ?? void 0, tool ? scene.defaults.color : OVERLAY_COLOR);
				if (measured) scene = measured;
				syncTextSizeButton();
				status.textContent = `${scene.shapes.length} shapes · tool ${tool ?? "none"} · zoom ${view.scale.toFixed(2)}`;
			}
			/** Scales and centers the image in the viewport — the state the reset button restores. */
			function fitToViewport() {
				view = fitView({
					width: canvas.clientWidth,
					height: canvas.clientHeight
				}, img.naturalWidth, img.naturalHeight);
				redraw();
			}
			function inputApi() {
				return {
					scene: () => scene,
					view: () => view,
					viewBounds: () => ({
						viewport: {
							width: canvas.clientWidth,
							height: canvas.clientHeight
						},
						image: {
							width: img.naturalWidth,
							height: img.naturalHeight
						}
					}),
					tool: () => tool,
					defaults: () => scene.defaults,
					selectedIds: () => selectedIds,
					setView: (next) => {
						view = next;
						redraw();
					},
					select: (ids) => {
						selectedIds = ids;
						canvas.style.cursor = "";
						redraw();
					},
					marquee: (rect) => {
						marquee = rect;
						redraw();
					},
					preview: (next) => {
						scene = next;
						redraw();
					},
					commit,
					undo,
					editText: (anchor, id) => openTextInput(anchor, id),
					setCursor: (css) => {
						canvas.style.cursor = css;
					}
				};
			}
			/**
			* Opens the editing field at `anchor`. With `id` the field is pre-filled with that
			* label and committing replaces it in place; without it the field writes a new label.
			*/
			function openTextInput(anchor, id) {
				closeTextInput();
				const editing = labelOf(id);
				editingId = editing?.id ?? null;
				editingFontSize = editing?.fontSize ?? 18;
				const field = document.createElement("textarea");
				field.className = "ie-text-input";
				field.dataset.testid = "editor-text-input";
				field.spellcheck = false;
				field.value = editing?.text ?? "";
				const position = worldToScreen(view, anchor);
				field.style.left = `${position.x}px`;
				field.style.top = `${position.y}px`;
				const button = makeSizeButton("editor-text-size", () => toggleSizePalette(button));
				button.style.left = `${position.x}px`;
				button.style.top = `${position.y - TEXT_SIZE_BUTTON_GAP}px`;
				button.textContent = `${editingFontSize}`;
				textInput = field;
				textSizeButton = button;
				shapeSizeButton.hidden = true;
				stage.append(field, button);
				sizeTextField();
				field.focus();
				field.addEventListener("keydown", (event) => {
					if (event.key === "Escape") {
						closeTextInput();
						return;
					}
					if (event.key !== "Enter") return;
					event.preventDefault();
					if (event.ctrlKey || event.metaKey) {
						insertLineBreak(field);
						return;
					}
					commitText(anchor, field.value);
				});
				field.addEventListener("blur", () => {
					if (textInput) commitText(anchor, field.value);
				});
				field.addEventListener("input", sizeTextField);
			}
			/** Commits the field: an existing label is replaced in place, otherwise a new one is placed. */
			function commitText(anchor, value) {
				const id = editingId;
				const fontSize = editingFontSize;
				closeTextInput();
				const text = value.trim();
				if (text.length === 0) return;
				const editing = labelOf(id);
				if (editing) {
					if (editing.kind === "leader") {
						commit(replaceShape(scene, editing.id, {
							...editing,
							text,
							fontSize
						}));
						return;
					}
					commit(replaceShape(scene, editing.id, withFontSize({
						...editing,
						text
					}, fontSize)));
					return;
				}
				const gesture = tool === "speech" ? toolRegistry.speech.begin(anchor, scene.defaults) : toolRegistry.text.begin(anchor, scene.defaults);
				gesture.withText(text, fontSize);
				commit(addShape(scene, gesture.finish()));
			}
			function closeTextInput() {
				const field = textInput;
				const button = textSizeButton;
				textInput = null;
				textSizeButton = null;
				editingId = null;
				if (field) field.remove();
				if (button) button.remove();
				syncTextSizeButton();
			}
			/** The field mirrors the label's drawn size at the current zoom, so typing never wraps mid-word. */
			function sizeTextField() {
				if (!textInput) return;
				const extent = textExtent(textInput.value, editingFontSize);
				textInput.style.fontSize = `${editingFontSize * view.scale}px`;
				textInput.style.width = `${Math.max(extent.w * view.scale, 120) + 12}px`;
				textInput.style.height = `${extent.h * view.scale + 10}px`;
			}
			/** Splits the field at the caret so Ctrl+Enter reads as starting a new line. */
			function insertLineBreak(field) {
				const caret = field.selectionEnd;
				field.value = field.value.slice(0, field.selectionStart) + "\n" + field.value.slice(caret);
				field.selectionStart = caret + 1;
				field.selectionEnd = caret + 1;
				sizeTextField();
			}
			/** The selected shapes, in stacking order. */
			function selectedShapes() {
				return scene.shapes.filter((shape) => selectedIds.includes(shape.id));
			}
			/** The selected labels, balloons and callouts, in stacking order — the shapes that carry text. */
			function selectedLabels() {
				return scene.shapes.filter((shape) => (shape.kind === "text" || shape.kind === "speech" || shape.kind === "leader") && selectedIds.includes(shape.id));
			}
			/** The label, balloon or callout behind `id`, or undefined for a fresh one. */
			function labelOf(id) {
				if (id === null || id === void 0) return void 0;
				const shape = shapeOf(scene, id);
				if (shape && (shape.kind === "text" || shape.kind === "speech" || shape.kind === "leader")) return shape;
			}
			/** Floating font-size button above the selected label or balloon, hidden while a field is open. */
			function syncTextSizeButton() {
				const target = selectedLabels()[0];
				if (!target || textInput) {
					shapeSizeButton.hidden = true;
					return;
				}
				const position = worldToScreen(view, localToWorld(target.transform, {
					x: 0,
					y: 0
				}));
				shapeSizeButton.style.left = `${position.x}px`;
				shapeSizeButton.style.top = `${position.y - TEXT_SIZE_BUTTON_GAP}px`;
				shapeSizeButton.textContent = `${Math.round(target.fontSize)}`;
				shapeSizeButton.hidden = false;
			}
			function commit(next) {
				scene = next;
				history.push(next);
				redraw();
			}
			const toolButtons = EDITOR_TOOLS.map((name) => makeIconButton(`editor-tool-${name}`, TOOL_ICONS[name].label, TOOL_ICONS[name].icon, () => setTool(name)));
			let openPalette = null;
			const colorTrigger = makeTriggerButton("editor-color-picker", "Color", () => togglePalette("color"));
			const colorSwatch = document.createElement("span");
			colorSwatch.className = "ie-swatch";
			colorTrigger.appendChild(colorSwatch);
			const widthTrigger = makeTriggerButton("editor-width-picker", "Thickness", () => togglePalette("width"));
			const colorPopover = makePopover();
			const colorItems = COLOR_PRESETS.map((hex) => {
				const item = makeButton(`editor-color-${hex}`, "", () => pickColor(hex));
				item.className = "ie-btn ie-swatch";
				item.style.background = hex;
				item.title = hex;
				item.setAttribute("aria-label", hex);
				colorPopover.appendChild(item);
				return item;
			});
			const widthPopover = makePopover();
			const widthItems = WIDTH_PRESETS.map((px) => {
				const item = makeButton(`editor-width-${px}`, `${px}`, () => pickWidth(px));
				item.title = `${px}px`;
				item.setAttribute("aria-label", `${px}px`);
				widthPopover.appendChild(item);
				return item;
			});
			const undoButton = makeIconButton("editor-undo", "Undo (Ctrl+Z)", UNDO_ICON, () => undo());
			const resetButton = makeIconButton("editor-reset-view", "Reset view", RESET_ICON, fitToViewport);
			const saveButton = makeIconButton("editor-save", "Save", SAVE_ICON, () => {
				exportPng().then((blob) => options.onSave(blob));
			});
			const cancelButton = makeIconButton("editor-cancel", "Cancel", CANCEL_ICON, () => options.onCancel());
			toolbar.append(...toolButtons, separator(), colorTrigger, widthTrigger, separator(), resetButton, undoButton, separator(), saveButton, cancelButton, colorPopover, widthPopover);
			const sizePopover = makePopover();
			FONT_SIZE_PRESETS.forEach((px) => {
				const item = makeButton(`editor-font-size-${px}`, `${px}`, () => pickFontSize(px));
				item.title = `${px}px`;
				item.setAttribute("aria-label", `${px}px`);
				item.addEventListener("mousedown", (event) => event.preventDefault());
				sizePopover.appendChild(item);
			});
			const shapeSizeButton = makeSizeButton("editor-shape-size", () => toggleSizePalette(shapeSizeButton));
			shapeSizeButton.hidden = true;
			stage.append(shapeSizeButton, sizePopover);
			function makeButton(testid, label, onClick) {
				const button = document.createElement("button");
				button.className = "ie-btn";
				button.dataset.testid = testid;
				button.textContent = label;
				button.addEventListener("click", onClick);
				return button;
			}
			function makeIconButton(testid, label, icon, onClick) {
				const button = document.createElement("button");
				button.className = "ie-btn";
				button.dataset.testid = testid;
				button.innerHTML = icon;
				button.title = label;
				button.setAttribute("aria-label", label);
				button.addEventListener("click", onClick);
				return button;
			}
			function separator() {
				const sep = document.createElement("div");
				sep.className = "ie-sep";
				return sep;
			}
			function makeTriggerButton(testid, label, onClick) {
				const button = document.createElement("button");
				button.className = "ie-btn";
				button.dataset.testid = testid;
				button.title = label;
				button.setAttribute("aria-label", label);
				button.setAttribute("aria-expanded", "false");
				button.addEventListener("click", onClick);
				return button;
			}
			function makeSizeButton(testid, onClick) {
				const button = document.createElement("button");
				button.className = "ie-size-button";
				button.dataset.testid = testid;
				button.title = "Font size";
				button.setAttribute("aria-label", "Font size");
				button.setAttribute("aria-expanded", "false");
				button.addEventListener("mousedown", (event) => event.preventDefault());
				button.addEventListener("click", onClick);
				return button;
			}
			function makePopover() {
				const popover = document.createElement("div");
				popover.className = "ie-popover";
				popover.hidden = true;
				return popover;
			}
			function togglePalette(kind) {
				if (openPalette === kind) {
					closePalette();
					return;
				}
				closePalette();
				openPalette = kind;
				const trigger = kind === "color" ? colorTrigger : widthTrigger;
				const popover = kind === "color" ? colorPopover : widthPopover;
				popover.style.left = `${trigger.offsetLeft}px`;
				popover.hidden = false;
				syncPalette();
			}
			/** Opens the font palette directly below the size button that was clicked. */
			function toggleSizePalette(trigger) {
				if (openPalette === "size") {
					closePalette();
					return;
				}
				closePalette();
				openPalette = "size";
				trigger.setAttribute("aria-expanded", "true");
				sizePopover.style.left = `${trigger.offsetLeft}px`;
				sizePopover.style.top = `${trigger.offsetTop + trigger.offsetHeight}px`;
				sizePopover.hidden = false;
			}
			function closePalette() {
				if (openPalette === null) return;
				openPalette = null;
				colorPopover.hidden = true;
				widthPopover.hidden = true;
				sizePopover.hidden = true;
				textSizeButton?.setAttribute("aria-expanded", "false");
				shapeSizeButton.setAttribute("aria-expanded", "false");
				syncPalette();
			}
			function syncPalette() {
				colorTrigger.setAttribute("aria-expanded", openPalette === "color" ? "true" : "false");
				widthTrigger.setAttribute("aria-expanded", openPalette === "width" ? "true" : "false");
			}
			/** Applies a color to everything being colored: every selected shape plus the defaults, as one commit. */
			function pickColor(hex) {
				closePalette();
				const targets = selectedShapes();
				if (targets.length === 0) {
					setColor(hex);
					return;
				}
				commit(targets.reduce((acc, shape) => replaceShape(acc, shape.id, {
					...shape,
					color: hex
				}), setDefaults(scene, { color: hex })));
				syncToolbar();
			}
			/** Applies a thickness to everything being thickened: every selected shape plus the defaults, as one commit. */
			function pickWidth(px) {
				closePalette();
				const targets = selectedShapes();
				if (targets.length === 0) {
					setWidth(px);
					return;
				}
				commit(targets.reduce((acc, shape) => replaceShape(acc, shape.id, {
					...shape,
					width: px
				}), setDefaults(scene, { width: px })));
				syncToolbar();
			}
			/** Applies a size to everything being sized: the open field, or every selected label. */
			function pickFontSize(px) {
				closePalette();
				if (textInput) {
					editingFontSize = px;
					if (textSizeButton) textSizeButton.textContent = `${px}`;
					sizeTextField();
					return;
				}
				const targets = selectedLabels();
				if (targets.length === 0) return;
				commit(targets.reduce((acc, shape) => replaceShape(acc, shape.id, shape.kind === "leader" ? {
					...shape,
					fontSize: px
				} : withFontSize(shape, px)), scene));
			}
			function closeOnOutsideClick(event) {
				if (openPalette === null) return;
				const target = event.target;
				if (target instanceof Node) {
					if (colorTrigger.contains(target) || widthTrigger.contains(target)) return;
					if (colorPopover.contains(target) || widthPopover.contains(target)) return;
					if (sizePopover.contains(target) || shapeSizeButton.contains(target)) return;
					if (textSizeButton?.contains(target)) return;
				}
				closePalette();
			}
			function closeOnEscape(event) {
				if (event.key !== "Escape") return;
				closePalette();
			}
			function syncToolbar() {
				toolButtons.forEach((button, index) => markActive(button, EDITOR_TOOLS[index] === tool));
				colorItems.forEach((item, index) => markActive(item, COLOR_PRESETS[index] === scene.defaults.color));
				widthItems.forEach((item, index) => markActive(item, WIDTH_PRESETS[index] === scene.defaults.width));
				colorSwatch.style.background = scene.defaults.color;
				widthTrigger.innerHTML = widthGlyph(scene.defaults.width);
				widthTrigger.title = `Thickness ${scene.defaults.width}px`;
			}
			function markActive(button, active) {
				button.dataset.active = active ? "true" : "false";
				button.setAttribute("aria-pressed", active ? "true" : "false");
			}
			function setTool(next) {
				tool = next;
				scene = setDefaults(scene, {
					color: colors[next],
					width: widths[next]
				});
				selectedIds = [];
				syncToolbar();
				redraw();
			}
			function setColor(hex) {
				if (tool) colors[tool] = hex;
				scene = setDefaults(scene, { color: hex });
				syncToolbar();
				redraw();
			}
			function setWidth(px) {
				if (tool) widths[tool] = px;
				scene = setDefaults(scene, { width: px });
				syncToolbar();
				redraw();
			}
			function undo() {
				const previous = history.undo();
				if (!previous) return;
				scene = tool ? setDefaults(previous, {
					color: colors[tool],
					width: widths[tool]
				}) : previous;
				selectedIds = [];
				redraw();
			}
			function exportPng() {
				return imageReady.then(() => renderPng(img, scene));
			}
			function debugState() {
				return {
					tool,
					color: scene.defaults.color,
					width: scene.defaults.width,
					shapeCount: scene.shapes.length,
					selectedId: selectedIds[0] ?? null,
					selectedIds,
					scale: view.scale,
					offsetX: view.offsetX,
					offsetY: view.offsetY,
					transforms: scene.shapes.map((shape) => shape.transform),
					kinds: scene.shapes.map((shape) => shape.kind),
					texts: scene.shapes.flatMap((shape) => shape.kind === "text" || shape.kind === "speech" || shape.kind === "leader" ? [{
						text: shape.text,
						fontSize: shape.fontSize
					}] : [])
				};
			}
			window.addEventListener("resize", redraw);
			document.addEventListener("click", closeOnOutsideClick);
			window.addEventListener("keydown", closeOnEscape);
			syncToolbar();
			redraw();
			return {
				setTool,
				setColor,
				setWidth,
				undo,
				exportPng,
				debugState,
				dispose: () => {
					window.removeEventListener("resize", redraw);
					document.removeEventListener("click", closeOnOutsideClick);
					window.removeEventListener("keydown", closeOnEscape);
					detachInput();
					closeTextInput();
					URL.revokeObjectURL(objectUrl);
					root.remove();
					style.remove();
				}
			};
		}
		//#endregion
		//#region \0dsh-css:/home/apkawa/code/dsh-model-settings/packages/dsh-attach-editor/src/client/attach-editor-pane.module.css.mjs
		const css$2 = ".i7MzUG_pane{background:var(--dsw-alias-bg-layer-1);height:100%;min-height:0;color:var(--dsw-alias-label-primary);flex-direction:column;gap:8px;padding:10px;font:13px ui-sans-serif,system-ui,sans-serif;display:flex}.i7MzUG_idle{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xl);color:var(--dsw-alias-label-secondary);padding:14px}.i7MzUG_blocked{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xl);color:var(--dsw-alias-state-error-primary);padding:8px 10px}.i7MzUG_body{border:.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xl);flex:1;min-height:0;position:relative;overflow:hidden}";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"@apkawa/dsh-attach-editor/attach-editor-pane.module.css\"]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@apkawa/dsh-attach-editor";
			tag.dataset.pluginCss = "@apkawa/dsh-attach-editor/attach-editor-pane.module.css";
			tag.textContent = css$2;
			document.head.appendChild(tag);
		}
		var attach_editor_pane_module_css_default = {
			"blocked": "i7MzUG_blocked",
			"body": "i7MzUG_body",
			"pane": "i7MzUG_pane",
			"idle": "i7MzUG_idle"
		};
		//#endregion
		//#region src/client/attachmentRegistry.ts
		const entries = /* @__PURE__ */ new Map();
		/**
		* Remember one attachment for the editor. A file-kind attachment is never
		* remembered — only an image can open in the editor. Re-remembering an id
		* replaces its entry (the rail re-renders with fresh draft objects).
		* @param attachment - the runtime draft attachment the rail rendered.
		*/
		function rememberAttachment(attachment) {
			if (attachment.kind !== "image") return;
			entries.set(attachment.id, {
				id: attachment.id,
				blob: attachment.file,
				fileName: attachment.file.name,
				previewUrl: attachment.previewUrl ?? ""
			});
		}
		/** Drop one attachment (the rail removed it, or its entry was replaced). */
		function forgetAttachment(id) {
			entries.delete(id);
		}
		/** Resolve an attachment id to its remembered image entry. */
		function lookup(id) {
			return entries.get(id);
		}
		//#endregion
		//#region src/client/conversationReplace.ts
		let wiredResolver;
		/**
		* Install the conversation-surface resolver (or clear it). A resolver, not a
		* captured surface: the plugin activates before `conversation` is provided, so
		* every save re-reads the services instead of holding a stale capture.
		*/
		function setConversationActions(next) {
			wiredResolver = next;
		}
		function conversationActions() {
			return wiredResolver?.();
		}
		/**
		* Replace one draft attachment with re-exported bytes, honoring the composer's
		* refusal rule: while a send is in flight the draft must stay untouched.
		* @param surface - the conversation surface, undefined when unwired.
		* @param sessionId - the session the edit belongs to.
		* @param attachmentId - the attachment the editor was opened on.
		* @param blob - the exported PNG bytes.
		* @param fileName - the original attachment's name, kept on the new draft.
		* @returns whether the replacement landed, was refused, or was unavailable.
		*/
		function replaceDraftAttachment(surface, sessionId, attachmentId, blob, fileName) {
			if (surface === void 0) return "unavailable";
			if (isLockedPhase(surface.phase(sessionId))) return "blocked";
			const draft = surface.createDrafts(sessionId, [new File([blob], fileName, { type: "image/png" })])[0];
			if (draft === void 0) return "unavailable";
			if (!surface.addAttachments(sessionId, [draft.id])) {
				surface.releaseDraftAttachment(draft.id);
				return "blocked";
			}
			if (surface.removeAttachment(sessionId, attachmentId)) surface.releaseDraftAttachment(attachmentId);
			return "applied";
		}
		function isLockedPhase(phase) {
			return phase === "adjudicating" || phase === "submitting";
		}
		//#endregion
		//#region src/client/editSession.ts
		let active;
		const listeners = /* @__PURE__ */ new Set();
		/** Record the edit session; a second attachment replaces the first. */
		function beginEdit(sessionId, attachmentId, openedAt) {
			active = {
				sessionId,
				attachmentId,
				openedAt
			};
			listeners.forEach((listener) => listener(active));
			return active;
		}
		/** Clear the active edit (the editor closed, saved, or cancelled). */
		function endEdit() {
			active = void 0;
			listeners.forEach((listener) => listener(void 0));
		}
		function activeEdit() {
			return active;
		}
		/** Watch the active edit; the tab body re-renders on every change. */
		function subscribeEdit(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		}
		/**
		* Whether an open-tab attempt should run now: `skip` while no session surface
		* is mounted, `retry` while the mounted session has not adopted its surface yet
		* (the sidebar's programmatic open throws until adoption), `open` once adopted.
		*/
		function planOpenAttempt(mountedSessionId, adopted) {
			if (mountedSessionId === void 0) return "skip";
			if (adopted) return "open";
			return "retry";
		}
		//#endregion
		//#region src/client/AttachEditorPane.tsx
		/**
		* The "Annotate image" tab body. Idle until an image attachment's Edit opens
		* an edit session; then it resolves the attachment's Blob from the rail
		* registry and mounts the image editor into the body. A registry miss (the
		* attachment left the draft) shows the missing state and mounts nothing.
		* Saving composes the replacement through the conversation surface wired in
		* `index.ts`; a composer refusal (a send in flight) shows a visible blocked
		* banner and leaves the draft — and the editor — untouched. The tab's
		* lifetime signal ends the edit session when the tab closes; the editor is
		* disposed on unmount and on every edit-session change.
		*/
		/**
		* Render the tab body for the current edit session.
		* @param props - the seat props; `useTabInfo` carries the tab's lifetime signal.
		*/
		function AttachEditorPane(props) {
			const [edit, setEdit] = (0, react.useState)(() => activeEdit());
			const [banner, setBanner] = (0, react.useState)(null);
			const bodyRef = (0, react.useRef)(null);
			const signal = (props.useTabInfo?.())?.tab.signal;
			(0, react.useEffect)(() => subscribeEdit(setEdit), []);
			(0, react.useEffect)(() => {
				if (signal === void 0) return;
				const onAbort = () => {
					endEdit();
				};
				signal.addEventListener("abort", onAbort);
				return () => signal.removeEventListener("abort", onAbort);
			}, [signal]);
			const entry = edit === void 0 ? void 0 : lookup(edit.attachmentId);
			(0, react.useEffect)(() => {
				setBanner(null);
				if (edit === void 0 || entry === void 0 || bodyRef.current === null) return;
				const controller = mountImageEditor(bodyRef.current, {
					image: entry.blob,
					onSave: (blob) => {
						const outcome = replaceDraftAttachment(conversationActions(), edit.sessionId, edit.attachmentId, blob, entry.fileName);
						if (outcome === "applied") {
							endEdit();
							return;
						}
						setBanner(outcome === "blocked" ? "Cannot replace while sending" : "Cannot replace: the conversation surface is unavailable");
					},
					onCancel: () => {
						endEdit();
					}
				});
				return () => {
					controller.dispose();
				};
			}, [edit]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: attach_editor_pane_module_css_default.pane,
				"data-testid": "attach-editor-pane",
				children: edit === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: attach_editor_pane_module_css_default.idle,
					"data-testid": "attach-editor-idle",
					children: "Open an image attachment and press Edit image"
				}) : entry === void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: attach_editor_pane_module_css_default.idle,
					"data-testid": "attach-editor-missing",
					children: "This attachment is no longer in the draft"
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [banner !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: attach_editor_pane_module_css_default.blocked,
					role: "status",
					"data-testid": "attach-editor-blocked",
					children: banner
				}) : null, /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					ref: bodyRef,
					className: attach_editor_pane_module_css_default.body,
					"data-testid": "attach-editor-body"
				})] })
			});
		}
		//#endregion
		//#region \0dsh-css:/home/apkawa/code/dsh-model-settings/packages/dsh-attach-editor/src/client/attachments-rail.module.css.mjs
		const css$1 = ".BiYHrG_rail{flex-direction:column;gap:8px;min-width:0;padding:2px 10px 0;display:flex;position:relative}.BiYHrG_imageItem{width:64px;height:64px;position:relative}.BiYHrG_thumbnail{border:.5px solid var(--dsw-alias-border-l2-darkmode-thin);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-interactive-bg-hover);cursor:zoom-in;width:64px;height:64px;padding:0;overflow:hidden}.BiYHrG_thumbnail img{object-fit:cover;width:100%;height:100%;display:block}.BiYHrG_remove,.BiYHrG_removeRow{box-sizing:border-box;corner-shape:round;background:var(--dsw-alias-button-contrast-fill);width:18px;height:18px;color:var(--dsw-alias-label-primary-inverted);cursor:pointer;border:none;border-radius:50%;place-items:center;padding:0;display:grid}.BiYHrG_remove{z-index:1;opacity:0;transition:opacity .2s ease-in-out;position:absolute;top:4px;right:4px}.BiYHrG_imageItem:hover .BiYHrG_remove,.BiYHrG_remove:focus-visible{opacity:1}@media (pointer:coarse){.BiYHrG_remove{opacity:1}}@media (prefers-reduced-motion:reduce){.BiYHrG_remove{transition:none}}.BiYHrG_fileRow{align-items:center;gap:8px;min-width:0;display:flex}.BiYHrG_fileName{text-overflow:ellipsis;white-space:nowrap;min-width:0;color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;overflow:hidden}.BiYHrG_uploadState{color:var(--dsw-alias-label-secondary);flex:none;font-size:12px;line-height:18px}.BiYHrG_progressTrack{background:var(--dsw-alias-border-l2);border-radius:2px;width:72px;height:4px;display:inline-block}.BiYHrG_progressFill{background:var(--dsw-alias-interactive-bg-hover-strong);border-radius:2px;height:100%;display:block}.BiYHrG_indeterminate{color:var(--dsw-alias-label-secondary)}.BiYHrG_errorState{text-overflow:ellipsis;white-space:nowrap;min-width:0;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:18px;overflow:hidden}.BiYHrG_retry{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l3);height:24px;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;background:0 0;border-radius:12px;padding:0 8px;font-size:12px;line-height:18px}.BiYHrG_retry:hover{background:var(--dsw-alias-interactive-bg-hover)}.BiYHrG_retry:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-border-l3);outline:none}.BiYHrG_dropOverlay{z-index:2;border:2px dashed var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-xl);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);pointer-events:none;justify-content:center;align-items:center;gap:6px;font-size:12px;line-height:18px;display:flex;position:absolute;inset:0}.BiYHrG_dropHint{color:var(--dsw-alias-label-tertiary)}";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"@apkawa/dsh-attach-editor/attachments-rail.module.css\"]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@apkawa/dsh-attach-editor";
			tag.dataset.pluginCss = "@apkawa/dsh-attach-editor/attachments-rail.module.css";
			tag.textContent = css$1;
			document.head.appendChild(tag);
		}
		var attachments_rail_module_css_default = {
			"fileName": "BiYHrG_fileName",
			"retry": "BiYHrG_retry",
			"imageItem": "BiYHrG_imageItem",
			"uploadState": "BiYHrG_uploadState",
			"removeRow": "BiYHrG_removeRow",
			"indeterminate": "BiYHrG_indeterminate",
			"errorState": "BiYHrG_errorState",
			"dropHint": "BiYHrG_dropHint",
			"rail": "BiYHrG_rail",
			"progressFill": "BiYHrG_progressFill",
			"remove": "BiYHrG_remove",
			"fileRow": "BiYHrG_fileRow",
			"thumbnail": "BiYHrG_thumbnail",
			"progressTrack": "BiYHrG_progressTrack",
			"dropOverlay": "BiYHrG_dropOverlay"
		};
		//#endregion
		//#region src/client/attachmentRail.ts
		/** Images render as thumbnails, files as rows — the split drives that choice. */
		function splitAttachments(items) {
			return {
				images: items.filter((item) => item.kind === "image"),
				files: items.filter((item) => item.kind === "file")
			};
		}
		/** Only an image carries an edit affordance; a file row never offers one. */
		function isEditable(item) {
			return item.kind === "image";
		}
		/** The preview is a single opened id; opening a new item replaces it. */
		function openPreview(id) {
			return { openId: id };
		}
		function closePreview(state) {
			return { openId: null };
		}
		/** The opened preview resolves only to an image item — a file id never opens. */
		function previewOf(state, items) {
			if (state.openId === null) return void 0;
			const item = items.find((candidate) => candidate.id === state.openId);
			return item?.kind === "image" ? item : void 0;
		}
		/** uploading → progress bar, ready → actionable row, error → retry affordance. */
		function uploadView(upload) {
			if (upload === void 0) return {
				tone: "pending",
				progress: null,
				retry: false,
				detail: ""
			};
			if (upload.status === "uploading") {
				const total = upload.total;
				return {
					tone: "uploading",
					progress: total === void 0 || total <= 0 ? null : upload.loaded / total,
					retry: false,
					detail: ""
				};
			}
			if (upload.status === "ready") return {
				tone: "ready",
				progress: null,
				retry: false,
				detail: ""
			};
			return {
				tone: "error",
				progress: null,
				retry: true,
				detail: upload.message
			};
		}
		/** The drop overlay rides the document drag counter, gated by acceptance. */
		function dropOverlayVisible(canAcceptDrop, dragDepth) {
			return canAcceptDrop && dragDepth > 0;
		}
		//#endregion
		//#region \0dsh-css:/home/apkawa/code/dsh-model-settings/packages/dsh-attach-editor/src/client/preview-overlay.module.css.mjs
		const css = "._8lpjUa_backdrop{z-index:1000;place-items:center;padding:40px;display:grid;position:fixed;inset:0}._8lpjUa_mask{background:var(--dsw-alias-bg-mask-1);backdrop-filter:var(--dsw-mask-blur);position:absolute;inset:0}._8lpjUa_sheet{flex-direction:column;gap:10px;max-width:min(100%,1600px);display:flex;position:relative}._8lpjUa_header{align-items:center;gap:8px;display:flex}._8lpjUa_action{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-layer-1);height:28px;color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer;border-radius:14px;padding:0 10px;font-size:12px;line-height:18px}._8lpjUa_action:hover{background:var(--dsw-alias-interactive-bg-hover)}._8lpjUa_action:focus-visible{box-shadow:0 0 0 2px var(--dsw-alias-border-l3);outline:none}._8lpjUa_image{border-radius:var(--dsw-radius-xl);max-width:min(100%,1600px);max-height:calc(100vh - 140px);display:block}";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"@apkawa/dsh-attach-editor/preview-overlay.module.css\"]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@apkawa/dsh-attach-editor";
			tag.dataset.pluginCss = "@apkawa/dsh-attach-editor/preview-overlay.module.css";
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var preview_overlay_module_css_default = {
			"backdrop": "_8lpjUa_backdrop",
			"action": "_8lpjUa_action",
			"image": "_8lpjUa_image",
			"header": "_8lpjUa_header",
			"mask": "_8lpjUa_mask",
			"sheet": "_8lpjUa_sheet"
		};
		//#endregion
		//#region src/client/PreviewOverlay.tsx
		/**
		* The preview dialog over an image attachment: a portal on `document.body`
		* (the rail sits inside the composer card, so an absolute child cannot cover
		* the page), a dimming mask that closes on click, Escape to close, a focus
		* trap, and a header ABOVE the image carrying the edit affordance and the
		* close button. Mirrors the shipped `ImageLightbox` overlay mechanics; the
		* header is ours — the lightbox has no slot for an edit action.
		*/
		function PreviewOverlay(props) {
			const closeRef = (0, react.useRef)(null);
			const editRef = (0, react.useRef)(null);
			(0, react.useEffect)(() => {
				const previous = document.activeElement;
				closeRef.current?.focus();
				const onKeyDown = (event) => {
					if (event.key === "Escape") {
						event.stopPropagation();
						props.onClose();
						return;
					}
					if (event.key === "Tab") {
						event.preventDefault();
						(document.activeElement === editRef.current ? closeRef.current : editRef.current)?.focus();
					}
				};
				document.addEventListener("keydown", onKeyDown, true);
				return () => {
					document.removeEventListener("keydown", onKeyDown, true);
					if (previous instanceof HTMLElement) previous.focus();
				};
			}, [props.onClose]);
			return (0, react_dom.createPortal)(/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: preview_overlay_module_css_default.backdrop,
				role: "dialog",
				"aria-modal": "true",
				"aria-label": "Image preview",
				"data-testid": "attach-editor-preview",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					className: preview_overlay_module_css_default.mask,
					"aria-hidden": "true",
					"data-testid": "attach-editor-mask",
					onMouseDown: props.onClose
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: preview_overlay_module_css_default.sheet,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: preview_overlay_module_css_default.header,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							ref: editRef,
							type: "button",
							className: preview_overlay_module_css_default.action,
							"data-testid": "attach-editor-edit-button",
							onClick: props.onEdit,
							children: "Edit image"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							ref: closeRef,
							type: "button",
							className: preview_overlay_module_css_default.action,
							"data-testid": "attach-editor-close-button",
							onClick: props.onClose,
							children: "Close"
						})]
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
						className: preview_overlay_module_css_default.image,
						src: props.preview.previewUrl,
						alt: props.preview.fileName
					})]
				})]
			}), document.body);
		}
		//#endregion
		//#region src/client/AttachmentsRail.tsx
		/** Our occupant for the composer's `conversation.input.attachments` seat. */
		/**
		* Renders image thumbnails (click opens our preview overlay), file rows with
		* upload progress/retry, per-item remove buttons, and a drop overlay while a
		* file drag is over the window.
		* @param props - composer owner props plus the registrant's edit callback.
		*/
		function AttachmentsRail(props) {
			const items = props.attachments.flatMap((attachment) => attachment.kind === "image" ? [{
				kind: "image",
				id: attachment.id,
				fileName: attachment.file.name,
				previewUrl: attachment.previewUrl,
				width: attachment.width,
				height: attachment.height
			}] : [{
				kind: "file",
				id: attachment.id,
				fileName: attachment.file.name
			}]);
			const split = splitAttachments(items);
			const [previewState, setPreviewState] = (0, react.useState)({ openId: null });
			const [dragDepth, setDragDepth] = (0, react.useState)(0);
			const preview = previewOf(previewState, items);
			(0, react.useEffect)(() => {
				props.attachments.forEach(rememberAttachment);
				const shownIds = props.attachments.map((attachment) => attachment.id);
				return () => {
					shownIds.forEach(forgetAttachment);
				};
			}, [props.attachments]);
			(0, react.useEffect)(() => {
				if (!props.canAcceptDrop) return;
				const fileTransfer = (event) => {
					if (event.dataTransfer === null || !event.dataTransfer.types.includes("Files")) return null;
					return event.dataTransfer;
				};
				const droppedDirectories = (dataTransfer, files) => {
					const directories = /* @__PURE__ */ new Set();
					files.forEach((file, index) => {
						if (dataTransfer.items[index]?.webkitGetAsEntry()?.isDirectory === true) directories.add(file);
					});
					return directories;
				};
				const onDragEnter = (event) => {
					if (fileTransfer(event) === null) return;
					event.preventDefault();
					setDragDepth((depth) => depth + 1);
				};
				const onDragOver = (event) => {
					const dataTransfer = fileTransfer(event);
					if (dataTransfer === null) return;
					event.preventDefault();
					dataTransfer.dropEffect = "copy";
				};
				const onDragLeave = (event) => {
					if (fileTransfer(event) === null) return;
					if (document.documentElement === event.target && (event.clientX <= 0 || event.clientY <= 0 || event.clientX >= window.innerWidth || event.clientY >= window.innerHeight)) {
						setDragDepth(0);
						return;
					}
					setDragDepth((depth) => Math.max(0, depth - 1));
				};
				const onDrop = (event) => {
					const dataTransfer = fileTransfer(event);
					if (dataTransfer === null) return;
					event.preventDefault();
					setDragDepth(0);
					const files = Array.from(dataTransfer.files);
					props.onAddFiles(files, droppedDirectories(dataTransfer, files));
				};
				const onDragEnd = () => setDragDepth(0);
				document.addEventListener("dragenter", onDragEnter);
				document.addEventListener("dragover", onDragOver);
				document.addEventListener("dragleave", onDragLeave);
				document.addEventListener("drop", onDrop);
				window.addEventListener("dragend", onDragEnd);
				return () => {
					document.removeEventListener("dragenter", onDragEnter);
					document.removeEventListener("dragover", onDragOver);
					document.removeEventListener("dragleave", onDragLeave);
					document.removeEventListener("drop", onDrop);
					window.removeEventListener("dragend", onDragEnd);
				};
			}, [props.canAcceptDrop, props.onAddFiles]);
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: attachments_rail_module_css_default.rail,
				"data-testid": "attach-editor-rail",
				children: [
					split.images.map((item) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: attachments_rail_module_css_default.imageItem,
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: attachments_rail_module_css_default.thumbnail,
							"data-attachment-kind": "image",
							"data-testid": "attach-editor-thumb",
							onClick: () => {
								if (!isEditable(item)) return;
								setPreviewState(openPreview(item.id));
							},
							children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
								src: item.previewUrl,
								alt: item.fileName
							})
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: attachments_rail_module_css_default.remove,
							"aria-label": "Remove attachment",
							"data-testid": "attach-editor-remove",
							onClick: () => props.onRemoveAttachment(item.id)
						})]
					}, item.id)),
					split.files.map((item) => {
						const view = uploadView(props.uploads[item.id]);
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: attachments_rail_module_css_default.fileRow,
							"data-attachment-kind": "file",
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: attachments_rail_module_css_default.fileName,
									children: item.fileName
								}),
								view.tone === "pending" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: attachments_rail_module_css_default.uploadState,
									children: "Preparing…"
								}) : null,
								view.tone === "uploading" ? view.progress === null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: attachments_rail_module_css_default.indeterminate,
									children: "Uploading…"
								}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: attachments_rail_module_css_default.progressTrack,
									children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: attachments_rail_module_css_default.progressFill,
										style: { width: `${Math.round(view.progress * 100)}%` }
									})
								}) : null,
								view.tone === "ready" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: attachments_rail_module_css_default.uploadState,
									children: "Uploaded"
								}) : null,
								view.tone === "error" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
									className: attachments_rail_module_css_default.errorState,
									children: view.detail
								}) : null,
								view.retry ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: attachments_rail_module_css_default.retry,
									"data-testid": "attach-editor-retry",
									onClick: () => props.onRetryFile(item.id),
									children: "Retry"
								}) : null,
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
									type: "button",
									className: attachments_rail_module_css_default.removeRow,
									"aria-label": "Remove attachment",
									"data-testid": "attach-editor-remove",
									onClick: () => props.onRemoveAttachment(item.id)
								})
							]
						}, item.id);
					}),
					dropOverlayVisible(props.canAcceptDrop, dragDepth) ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: attachments_rail_module_css_default.dropOverlay,
						"data-testid": "attach-editor-drop-overlay",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "Drop files here" }), props.dropLimits !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: attachments_rail_module_css_default.dropHint,
							children: [
								"Up to ",
								props.dropLimits.count,
								" images, ",
								props.dropLimits.size,
								" each"
							]
						}) : null]
					}) : null,
					preview !== void 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PreviewOverlay, {
						preview,
						onEdit: () => {
							props.onEditImage?.(preview.id);
							setPreviewState(closePreview(previewState));
						},
						onClose: () => setPreviewState(closePreview(previewState))
					}) : null
				]
			});
		}
		//#endregion
		//#region src/client/index.ts
		/** The tab type's identity: the key its body registers under, and the kind it opens by. */
		const TAB_ID = "@apkawa/dsh-attach-editor";
		const TAB_KIND = "attach-editor";
		/** The cordis services this plugin's apply reads. */
		const inject = [
			"connection",
			"slots",
			"sidebarRight",
			"sidebarRightTabs",
			"uiWorkspace"
		];
		/**
		* Register the "Annotate image" tab.
		* @param ctx - the browser plugin context.
		*/
		function apply(ctx) {
			const slots = ctx.get("slots");
			const sidebarRight = ctx.get("sidebarRight");
			const sidebarRightTabs = ctx.get("sidebarRightTabs");
			ctx.effect(() => {
				setConversationActions(() => conversationActionsFor(ctx.get("conversation"), ctx.get("sessions")));
				return () => {
					setConversationActions(void 0);
				};
			}, "attach-editor: save-replace actions");
			let desiredSession;
			const attempt = () => {
				if (desiredSession === void 0) return;
				const mounted = sidebarRight.mounted.getSnapshot();
				const plan = planOpenAttempt(mounted, mounted === desiredSession);
				if (plan === "skip") return;
				if (plan === "retry") {
					setTimeout(() => attempt(), 0);
					return;
				}
				try {
					sidebarRight.openTab(TAB_KIND);
				} catch {
					setTimeout(() => attempt(), 0);
				}
			};
			ctx.effect(() => sidebarRight.mounted.subscribe(() => attempt()), "attach-editor: edit open attempt");
			ctx.effect(() => sidebarRightTabs.register({
				id: TAB_ID,
				kind: TAB_KIND,
				title: () => "Annotate image",
				guide: [{
					id: "attach-editor",
					order: 45,
					title: () => "Annotate image",
					description: () => "Draw on an attachment before it is sent"
				}]
			}), "attach-editor: tab type");
			const railComponent = (props) => AttachmentsRail({
				...props,
				onEditImage: (attachmentId) => {
					if (props.sessionId === void 0) return;
					beginEdit(props.sessionId, attachmentId, Date.now());
					desiredSession = props.sessionId;
					attempt();
				}
			});
			ctx.effect(() => slots.inject("conversation.input.attachments", () => slots.register({
				name: "conversation.input.attachments",
				priority: -1
			}, railComponent)), "attach-editor: rail");
			ctx.effect(() => slots.inject("sidebar.right.pane.tab", () => slots.register({
				name: "sidebar.right.pane.tab",
				key: TAB_ID,
				inject: () => ({})
			}, AttachEditorPane)), "attach-editor: tab body");
		}
		/**
		* Build the conversation surface from the mirrors, or report it unavailable.
		* The composition mirrors the composer wrapper verbatim
		* (`ui-conversation/src/client/apply.ts`): a successful intake runs
		* `conversation.createDrafts(sessionId, uploads)` then
		* "if (!shell.addFiles(references, drafts.map(d => d.id)))
		* conversation.releaseDraftAttachments(drafts)", and removal runs
		* "if (shell.removeAttachment(id)) conversation.releaseDraftAttachment(id)".
		* The refusal rule is the facade guard (`ui-conversation/src/client/input/facade.ts`):
		* "if (this.snapshot.phase === 'adjudicating' || this.snapshot.phase ===
		* 'submitting') return false" — a boolean refusal, not a throw, so the pane
		* shows its blocked state instead of corrupting the draft.
		* @param conversation - the conversation service mirror, absent on a bare host.
		* @param sessions - the session registry mirror, absent on a bare host.
		*/
		function conversationActionsFor(conversation, sessions) {
			if (conversation === void 0 || sessions === void 0) return void 0;
			const shellFor = (sessionId) => {
				if (sessions.binding(sessionId) === void 0) return void 0;
				return conversation.input.shell(sessionId);
			};
			return {
				createDrafts: (sessionId, files) => sessions.binding(sessionId) === void 0 ? [] : conversation.createDrafts(sessionId, files),
				addAttachments: (sessionId, ids) => shellFor(sessionId)?.addAttachments(ids) ?? false,
				removeAttachment: (sessionId, id) => shellFor(sessionId)?.removeAttachment(id) ?? false,
				releaseDraftAttachment: (id) => {
					conversation.releaseDraftAttachment(id);
				},
				phase: (sessionId) => shellFor(sessionId)?.snapshot.phase ?? "idle"
			};
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
