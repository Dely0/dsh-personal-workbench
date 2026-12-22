import { fileURLToPath } from 'node:url'
export default {
  entry: { fixture: fileURLToPath(new URL('./fixture.tsx', import.meta.url)) }, outDir: fileURLToPath(new URL('../../../_local-build/ai-dialogs', import.meta.url)), format: 'iife', platform: 'browser', dts: false,
  clean: false, define: { 'process.env.NODE_ENV': JSON.stringify('development') },
  deps: { alwaysBundle: () => true },
}
