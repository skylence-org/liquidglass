/** A group of options, as the bindings take one, and render as an `<optgroup>`. */
export type OptionGroup<Option> = { label: string; options: readonly Option[]; disabled?: boolean | undefined }

type Grouped = { group?: string | undefined }

/**
 * The entries of a select with every option that names a `group` under it: one group for each name, where the first
 * option of it stands, in the order the options are in. Options without one, and groups that are written out, stay as
 * they are.
 */
export function groupOptions<Option extends Grouped>(
  entries: readonly (Option | OptionGroup<Option>)[],
): (Option | OptionGroup<Option>)[] {
  const groups = new Map<string, Option[]>()
  const out: (Option | OptionGroup<Option>)[] = []
  for (const entry of entries) {
    if ('options' in entry || entry.group === undefined || entry.group === '') {
      out.push(entry)
      continue
    }
    const options = groups.get(entry.group)
    if (options === undefined) {
      const first = [entry]
      groups.set(entry.group, first)
      out.push({ label: entry.group, options: first })
    } else options.push(entry)
  }
  return out
}
