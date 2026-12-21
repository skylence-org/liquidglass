import { describe, expect, it } from 'vite-plus/test'

import {
  completionOf,
  fold,
  rank,
  RemoteAnswers,
  rowsOf,
  settle,
  type SearchItem,
  type SearchLayer,
} from './search-model.ts'

const item = (label: string, more: Partial<SearchItem> = {}): SearchItem => ({ value: label, label, ...more })

const apps: SearchLayer = {
  value: 'apps',
  label: 'Apps',
  items: [item('Notes'), item('Mail'), item('Music', { keywords: ['songs'] }), item('Voice Notes')],
}
const files: SearchLayer = { value: 'files', label: 'Files', items: [item('notes.txt'), item('report.pdf')] }
const people: SearchLayer = { value: 'people', label: 'People', items: [item('Nora Ames')] }
const none = new Map<string, readonly SearchItem[]>()

/** Lets every promise that can settle do so: a macrotask runs after all of them, and waits for no time. */
const flush = (): Promise<void> =>
  new Promise((done) => {
    setTimeout(done, 0)
  })

/** A promise the test settles: it stays pending until `settle` is called. */
const held = <T>(): { promise: Promise<T>; settle: (value: T) => void } => {
  let resolve: ((value: T) => void) | undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return {
    promise,
    settle: (value) => {
      resolve?.(value)
    },
  }
}

const labels = (rows: { item: SearchItem }[]): string[] => rows.map((row) => row.item.label)

describe('matching', () => {
  it('compares letters without case or accents', () => {
    expect(fold('Şikâyet')).toBe('sikayet')
    expect(fold('İstanbul')).toBe('istanbul')
    expect(fold('ISPARTA ı')).toBe('isparta i')
  })

  it('ranks the start of the label, then of a word, then anywhere, then a keyword', () => {
    expect(rank(item('Notes'), 'not')).toBe(5)
    expect(rank(item('Voice Notes'), 'not')).toBe(4)
    expect(rank(item('Keynote'), 'not')).toBe(3)
    expect(rank(item('Music', { keywords: ['songs'] }), 'song')).toBe(2)
    expect(rank(item('Mail'), 'not')).toBe(0)
    expect(rank(item('Mail'), '')).toBe(1)
  })

  it('treats a dot, a dash, an underscore and a slash as the end of a word', () => {
    expect(rank(item('annual-report.pdf'), 'report')).toBe(4)
    expect(rank(item('a/b_c'), 'c')).toBe(4)
  })
})

describe('the rows a query lists', () => {
  it('lists the best match first and equals in the layers order, across layers', () => {
    const { rows } = rowsOf([apps, files, people], null, 'not', none, 50)
    expect(labels(rows)).toEqual(['Notes', 'notes.txt', 'Voice Notes'])
    expect(rows.map((row) => row.layer.value)).toEqual(['apps', 'files', 'apps'])
  })

  it('lists one layer alone, all of it for an empty query', () => {
    const { rows, answered } = rowsOf([apps, files], files, '', none, 50)
    expect(labels(rows)).toEqual(['notes.txt', 'report.pdf'])
    expect([...answered]).toEqual([files])
  })

  it('names every layer that answered, also one whose rows the limit left out', () => {
    const { rows, answered } = rowsOf([apps, files, people], null, 'n', none, 1)
    expect(labels(rows)).toEqual(['Notes'])
    expect([...answered].map((l) => l.value)).toEqual(['apps', 'files', 'people'])
  })

  it('lists at least one row, whatever the limit', () => {
    expect(rowsOf([apps], null, 'm', none, 0).rows).toHaveLength(1)
  })

  it('ranks what a layer sent later at least 1 and lists a result once', () => {
    const remote = new Map<string, readonly SearchItem[]>([['files', [item('draft.md'), item('notes.txt')]]])
    const { rows } = rowsOf([apps, files], null, 'not', remote, 50)
    expect(labels(rows)).toEqual(['Notes', 'notes.txt', 'Voice Notes', 'draft.md'])
  })

  it('completes the text with the best match when it begins with what was typed', () => {
    const top = rowsOf([apps], null, 'no', none, 50).rows[0]
    expect(completionOf(top, 'no')).toBe('tes')
    expect(completionOf(top, 'NO')).toBe('tes')
    expect(completionOf(top, '')).toBe('')
    expect(completionOf(top, 'notes')).toBe('')
    expect(completionOf(undefined, 'no')).toBe('')
    expect(completionOf({ item: item('x'.repeat(40)) }, 'x'.repeat(32))).toBe('')
  })
})

/** What a layer that searches for itself answers, by query: an array answers, an Error rejects. */
function remoteLayer(answers: Record<string, SearchItem[] | Error>, log: string[] = []): SearchLayer {
  return {
    value: 'files',
    label: 'Files',
    search: async (query, signal) => {
      log.push(query)
      await flush()
      if (signal.aborted) throw new Error('aborted')
      const answer = answers[query]
      if (answer instanceof Error || answer === undefined) throw answer ?? new Error('no answer')
      return answer
    },
  }
}

describe('the layers that answer later', () => {
  it('lists what a layer sent, and counts what is still out', async () => {
    const layer = remoteLayer({ f: [item('foo.txt')] })
    const remote = new RemoteAnswers(() => {})
    remote.ask([layer, apps], 'f', null)
    expect(remote.waiting).toBe(1)
    await flush()
    await flush()
    expect(remote.waiting).toBe(0)
    expect(labels(rowsOf([layer], null, 'f', remote.answers, 50).rows)).toEqual(['foo.txt'])
  })

  it('does not keep a rejected search as the answer to what was typed since (theirs listed foo.txt for "bar", review 20)', async () => {
    const layer = remoteLayer({ f: [item('foo.txt')], fz: new Error('down') })
    const remote = new RemoteAnswers(() => {})
    remote.ask([layer], 'f', null)
    await flush()
    await flush()
    expect(labels(rowsOf([layer], null, 'f', remote.answers, 50).rows)).toEqual(['foo.txt'])
    remote.ask([layer], 'fz', null)
    await flush()
    await flush()
    expect(rowsOf([layer], null, 'fz', remote.answers, 50).rows).toEqual([])
  })

  it('keeps the last answer listed until the next one arrives', async () => {
    const layer = remoteLayer({ f: [item('foo.txt')], fo: [item('foo.txt'), item('fox.txt')] })
    const remote = new RemoteAnswers(() => {})
    remote.ask([layer], 'f', null)
    await flush()
    await flush()
    remote.ask([layer], 'fo', null)
    expect(labels(rowsOf([layer], null, 'fo', remote.answers, 50).rows)).toEqual(['foo.txt'])
    await flush()
    await flush()
    expect(labels(rowsOf([layer], null, 'fo', remote.answers, 50).rows)).toEqual(['foo.txt', 'fox.txt'])
  })

  it('aborts what is out when it asks again, and takes nothing from it', async () => {
    const signals: AbortSignal[] = []
    const out = { a: held<SearchItem[]>(), ab: held<SearchItem[]>() }
    const layer: SearchLayer = {
      value: 'files',
      label: 'Files',
      search: (query, signal) => {
        signals.push(signal)
        return out[query as keyof typeof out].promise
      },
    }
    const remote = new RemoteAnswers(() => {})
    remote.ask([layer], 'a', null)
    await flush()
    remote.ask([layer], 'ab', null)
    expect(signals[0]?.aborted).toBe(true)
    // The first search answers last: what replaced it has already been taken.
    out.ab.settle([item('ab.txt')])
    await flush()
    out.a.settle([item('a.txt')])
    await flush()
    expect(remote.waiting).toBe(0)
    expect(labels(rowsOf([layer], null, 'ab', remote.answers, 50).rows)).toEqual(['ab.txt'])
  })

  it('asks only the chosen layer', async () => {
    const log: string[] = []
    const layer = remoteLayer({ f: [item('foo.txt')] }, log)
    const remote = new RemoteAnswers(() => {})
    remote.ask([layer], 'f', 'apps')
    expect(log).toEqual([])
    expect(remote.waiting).toBe(0)
    remote.ask([layer], 'f', 'files')
    await flush()
    await flush()
    expect(log).toEqual(['f'])
  })

  it('lets every answer go when the field is not looking, and takes none that is still out', async () => {
    const layer = remoteLayer({ f: [item('foo.txt')] })
    const remote = new RemoteAnswers(() => {})
    remote.ask([layer], 'f', null)
    await flush()
    await flush()
    remote.ask([layer], 'f', null)
    remote.clear()
    await flush()
    await flush()
    expect(remote.answers.size).toBe(0)
    expect(remote.waiting).toBe(0)
  })
})

describe('a chosen result that has been acted on', () => {
  it('empties the field once the action has settled', async () => {
    let text = 'rep'
    settle(
      Promise.resolve(),
      'rep',
      () => text,
      () => {
        text = ''
      },
    )
    await flush()
    expect(text).toBe('')
  })

  it('leaves what was typed meanwhile (theirs emptied the field under newer typing, review 24)', async () => {
    let text = 'rep'
    const action = held<void>()
    settle(
      action.promise,
      'rep',
      () => text,
      () => {
        text = ''
      },
    )
    text = 'report'
    action.settle()
    await flush()
    expect(text).toBe('report')
  })

  it('keeps the text of an action that failed, and hands back its result', async () => {
    let text = 'rep'
    const failed = Promise.reject(new Error('no'))
    expect(
      settle(
        failed,
        'rep',
        () => text,
        () => {
          text = ''
        },
      ),
    ).toBe(failed)
    await flush()
    expect(text).toBe('rep')
  })
})
