/** What GlassTabs and GlassTabBar share: the ids that tie a tab list's tabs to their panels, and its first tab. */

const slug = (value: string): string => encodeURIComponent(value).replaceAll('%', '_')
export const tabId = (id: string, value: string): string => `${id}-tab-${slug(value)}`
export const panelId = (id: string, value: string): string => `${id}-panel-${slug(value)}`

/** The first tab that can be reached. */
export const firstOf = (tabs: readonly { value: string; disabled?: boolean | undefined }[]): string | null =>
  tabs.find((tab) => tab.disabled !== true)?.value ?? null
