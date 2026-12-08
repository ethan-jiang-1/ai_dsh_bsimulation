/**
 * Minimal ambient declaration for the `ws` runtime package.
 *
 * This workspace depends on `ws` (a Chrome DevTools Protocol client) but not on
 * `@types/ws`, so the probes' TypeScript project would otherwise see an
 * implicitly-`any` module. Only the surface the probes use is declared: the
 * CDP session code opens a socket, streams JSON frames, and closes it.
 */
declare module 'ws' {
  /** Connection options the probes pass (the inspector's Cookie auth header). */
  export interface WebSocketClientOptions {
    headers?: Record<string, string> | undefined
  }

  /** A WebSocket frame as `ws` hands it to a listener. */
  export type WebSocketFrame = string | Buffer | ArrayBuffer | Buffer[]

  /** The subset of `ws`'s client this repository uses. */
  export default class WebSocket {
    static readonly CONNECTING: number
    static readonly OPEN: number
    static readonly CLOSING: number
    static readonly CLOSED: number
    readonly readyState: number
    constructor(address: string | URL, options?: WebSocketClientOptions)
    on(event: 'message', listener: (data: WebSocketFrame, isBinary: boolean) => void): this
    on(event: 'error', listener: (error: Error) => void): this
    on(event: 'close', listener: (code: number, reason: Buffer) => void): this
    on(event: 'open', listener: () => void): this
    once(event: 'message', listener: (data: WebSocketFrame, isBinary: boolean) => void): this
    once(event: 'error', listener: (error: Error) => void): this
    once(event: 'close', listener: (code: number, reason: Buffer) => void): this
    once(event: 'open', listener: () => void): this
    send(data: string, callback?: (error?: Error) => void): void
    close(code?: number, reason?: string): void
    terminate(): void
  }
}
