window.__ModuleLoader__.load({
	id: "@apkawa/dsh-mcp-settings",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		//#region src/client/index.ts
		/** Required services (cordis fiber inject). */
		const inject = [
			"slots",
			"connection",
			"remote"
		];
		function apply(_ctx) {}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
