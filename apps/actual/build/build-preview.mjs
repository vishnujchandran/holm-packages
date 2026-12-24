import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = dirname(fileURLToPath(import.meta.url))
const root = join(dir, '..')
const out = join(root, 'build', 'holm')

rmSync(out, { recursive: true, force: true })
mkdirSync(join(root, 'build'), { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'actual-holm-'))
const staged = join(temp, 'app')
try {
  execFileSync('python3', [join(dir, 'preview', 'stage.py'), staged, root], { stdio: 'inherit' })
  execFileSync('holm', ['app', 'identity', 'generate', staged], { stdio: 'inherit' })
  cpSync(staged, out, { recursive: true })
  console.log('Built', out)
} finally {
  rmSync(temp, { recursive: true, force: true })
}
