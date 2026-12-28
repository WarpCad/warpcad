// SPDX-License-Identifier: AGPL-3.0-or-later
// Vite resolves these imports at build time; `vue-tsc --noEmit` needs to be
// told they exist. `npm run typecheck` is a CI gate here (CLAUDE.md
// Conventions), so a missing shim is a failing build rather than a warning.
declare module '*.css'

// The two JSCAD serializers are plain CommonJS with no bundled types
// (`TODO/io-003`). Only `serialize` is used; its chunks are an `ArrayBuffer` for
// binary STL and a string for OBJ.
declare module '@jscad/stl-serializer' {
  const serializer: {
    mimeType: string
    serialize(options: { binary?: boolean }, ...objects: any[]): Array<ArrayBuffer | string>
  }
  export default serializer
}
declare module '@jscad/obj-serializer' {
  const serializer: {
    mimeType: string
    serialize(options: { triangulate?: boolean }, ...objects: any[]): Array<ArrayBuffer | string>
  }
  export default serializer
}

// JSCAD's booleans before it merges their flat faces (`TODO/core-177`), used by
// `src/core/kernel/retessellate.js`. Not exported by the package, so it has no types.
declare module '@jscad/modeling/src/operations/booleans/*' {
  import type { Geom3 } from '@jscad/modeling/src/geometries/geom3/type'
  const combine: (first: Geom3, second: Geom3) => Geom3
  export default combine
}

// The snap the STL serializer runs, and the faces it leaves out (`TODO/core-207`), for
// `core/kernel/watertight.js`.
declare module '@jscad/modeling/src/operations/modifiers/snapPolygons.js' {
  import type { Poly3 } from '@jscad/modeling/src/geometries/poly3/type'
  const snapPolygons: (epsilon: number, polygons: Poly3[]) => Poly3[]
  export default snapPolygons
}

// The slice repair `extrudeFromSlices` runs, for `core/kernel/twist.js`.
declare module '@jscad/modeling/src/operations/extrusions/slice/repair.js' {
  type Slice = ReturnType<typeof import('@jscad/modeling').extrusions.slice.create>
  const repair: (slice: Slice) => Slice
  export default repair
}

// Vite's `?raw` suffix imports a file's text verbatim. Only specs use it: a spec that
// diffs against V1 source reads that source through Vite, which already resolves it,
// rather than needing Node's `fs` types (`TODO/core-026`, `colors.spec.js`).
declare module '*?raw' {
  const source: string
  export default source
}

// `import.meta.env` is replaced by Vite at build time. Only the flags the app reads are
// declared (`DEV` gates the developer-only scripted provider, `TODO/ai-010`), rather than
// pulling in all of `vite/client`'s ambient types. `BASE_URL` is the deploy base the help
// loader prefixes (`TODO/ui-061`). `VITE_E2E_HOOKS` is set only for the e2e build (`TODO/build-015`). `VITE_LIVE_BRIDGE=1` is set only for a build that carries the preview live bridge (`mcp/livePreview.js`).
//
// `import.meta.hot` exists under `npm run dev` only (`undefined` in a build). The live bridge
// (`TODO/ai-012`, `composables/useLiveBridge.js`) uses just these three calls of it.
interface ImportMeta {
  readonly env: { readonly DEV: boolean; readonly PROD: boolean; readonly MODE: string; readonly BASE_URL: string; readonly VITE_E2E_HOOKS?: string; readonly VITE_LIVE_BRIDGE?: string }
  glob(pattern: string | string[]): Record<string, () => Promise<any>>
  // The eager `?raw` form: every matching file's text, read through Vite instead of Node's `fs`
  // (`TODO/io-016`, `shareLink.spec.js` walking the project files under `examples/` and `e2e/`).
  glob(pattern: string | string[], options: { query: '?raw'; import: 'default'; eager: true }): Record<string, string>
  readonly hot?: {
    on(event: string, listener: (data: any) => void): void
    off(event: string, listener: (data: any) => void): void
    send(event: string, data?: any): void
  }
}

// `vite.config.js` `define` (`TODO/build-005`): the package version and short commit of this build.
declare const __APP_VERSION__: string
declare const __APP_COMMIT__: string
// `TODO/build-007`: the GA4 measurement ID baked in by a production build; `''` otherwise.
declare const __GA_MEASUREMENT_ID__: string
// `TODO/build-017`: the native shell the build targets (`tauri`, and so on); `''` on the web build.
declare const __SHELL__: string
// `TODO/ui-119`: where Help is read from, `https://app.warpcad.com/help/` in the native build; `''` on the web.
declare const __HELP_BASE__: string

// vite-plugin-pwa's virtual registration module (its own `client.d.ts` pulls in typings for every
// framework, none of which is installed here), narrowed to what `src/pwa.js` uses.
declare module 'virtual:pwa-register' {
  export interface RegisterSWOptions {
    immediate?: boolean
    onNeedReload?: () => void
    onOfflineReady?: () => void
    onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void
    onRegisterError?: (error: unknown) => void
  }
  export function registerSW(options?: RegisterSWOptions): (reloadPage?: boolean) => Promise<void>
}
