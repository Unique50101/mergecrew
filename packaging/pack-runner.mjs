import { chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = fileURLToPath(new URL('../', import.meta.url))
const extension = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const destination = resolve(process.argv[2] || '.')
const stage = await mkdtemp(join(tmpdir(), 'mergecrew-package-'))

try {
  await mkdir(destination, { recursive: true })
  await mkdir(join(stage, 'src'))
  for (const file of ['board.html', 'connection.js', 'codex-cli.js', 'setup-ui.js', 'page.js', 'provider.js', 'starter-assignment.js', 'store.js']) {
    await copyFile(join(root, 'src', file), join(stage, 'src', file))
  }

  const entry = join(stage, 'src/server.js')
  const server = await readFile(join(root, 'src/server.js'), 'utf8')
  await writeFile(entry, '#!/usr/bin/env node\n' + server)
  await chmod(entry, 0o755)
  await copyFile(join(root, 'packaging/README.md'), join(stage, 'README.md'))
  await writeFile(join(stage, 'package.json'), JSON.stringify({
    name: '@uniqueopensource/mergecrew',
    version: extension.version,
    description: 'Local runner and browser dashboard for MergeCrew coding agents.',
    license: extension.license,
    repository: extension.repository,
    engines: { node: extension.engines.node },
    bin: { mergecrew: 'src/server.js' },
    publishConfig: { registry: 'https://npm.pkg.github.com' }
  }, null, 2) + '\n')
  execFileSync('npm', ['pack', '--ignore-scripts', '--pack-destination', destination], {
    cwd: stage, stdio: 'inherit'
  })
} finally {
  await rm(stage, { recursive: true, force: true })
}
