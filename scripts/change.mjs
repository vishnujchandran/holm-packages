// For recipes that adjust the result of an upstream build (never its source). Each change must
// match exactly once, so a new release that moves something stops the build. Use it from a file
// in your build/ folder: import { change } from '../../scripts/change.mjs'
import { readFileSync, writeFileSync } from 'node:fs'

export function change(file, swaps) {
  let text = readFileSync(file, 'utf8')
  for (const [from, to] of swaps) {
    const count = text.split(from).length - 1
    if (count !== 1) throw new Error(`${file}: expected one match for ${from}, found ${count}`)
    text = text.replace(from, () => to)
  }
  writeFileSync(file, text)
}
