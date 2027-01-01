export declare class Log {
    namespace: string;
    constructor(namespace: string);
    newLog(sub: string): Log;
    log(...args: unknown[]): void;
    info(...args: unknown[]): void;
    warn(...args: unknown[]): void;
    debug(...args: unknown[]): void;
    error(...args: unknown[]): void;
    private print;
}
