import type { CheckOptions, Update } from '@tauri-apps/plugin-updater'

// Legacy entry point; application updates are disabled. Mihomo uses its own commands.
export const checkForUpdate = async (_options?: CheckOptions): Promise<Update | null> => null
