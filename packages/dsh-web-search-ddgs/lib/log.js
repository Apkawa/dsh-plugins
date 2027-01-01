// Vendored verbatim from packages/utils/src/log.ts (canonical source).
const registry = new Map();
export class Log {
    namespace;
    constructor(namespace) {
        this.namespace = namespace;
        const existing = registry.get(namespace);
        if (existing)
            return existing;
        registry.set(namespace, this);
    }
    newLog(sub) {
        return new Log(`${this.namespace}/${sub}`);
    }
    log(...args) {
        this.print('log', args);
    }
    info(...args) {
        this.print('info', args);
    }
    warn(...args) {
        this.print('warn', args);
    }
    debug(...args) {
        this.print('debug', args);
    }
    error(...args) {
        console.error(`ERROR [${this.namespace}] ${format(args)}`);
    }
    print(level, args) {
        if (process.env.DEBUG !== '1')
            return;
        console[level](`${level.toUpperCase()} [${this.namespace}] ${format(args)}`);
    }
}
function format(args) {
    return args.map(String).join(' ');
}
//# sourceMappingURL=log.js.map