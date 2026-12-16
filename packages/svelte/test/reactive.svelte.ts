/** Props a test can change after mounting: the component sees each assignment as a prop change. */
export function reactive<T extends object>(initial: T): T {
  const props = $state(initial)
  return props
}
