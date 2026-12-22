import { registerHooks } from 'node:module'

/** The app's own rules for the seven-day plan, and its questions. */
export interface App { engine: typeof import('../../src/lib/engine.ts'); data: typeof import('../../src/data/index.ts') }

/** Loads them in Node. The app leaves out file endings in its imports, which Node does not accept by itself. */
export const loadApp = async (): Promise<App> => {
  registerHooks({
    resolve(name, context, next) {
      if (!name.startsWith('.') || /\.\w+$/.test(name)) return next(name, context)
      try { return next(`${name}.ts`, context) } catch { return next(`${name}/index.ts`, context) }
    },
  })
  return { engine: await import('../../src/lib/engine.ts'), data: await import('../../src/data/index.ts') }
}
