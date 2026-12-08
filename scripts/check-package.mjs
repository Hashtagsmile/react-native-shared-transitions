// Checks what `npm publish` would ship, after `npm run build`:
// every entry point in the library's package.json (each `exports` subpath
// included) is in the tarball, with the ESM markers builder-bob writes, the
// README and LICENSE, and no tests, configs or old build output.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const dir = 'packages/react-native-shared-transitions'
const pkg = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8'))

// `npm pack` runs `prepare` (bob build) even with --ignore-scripts, and its
// log comes first on stdout; the JSON starts at the line that is just "[" or
// "{". npm 10 prints an array of packs, npm 12 an object keyed by package
// name (the Release workflow installs the latest npm).
const stdout = execFileSync('npm', ['pack', '--dry-run', '--json', '--workspace', dir], {
  encoding: 'utf8',
})
const start = stdout.search(/^[[{]$/m)
if (start < 0) {
  console.error(`No JSON in the output of npm pack:\n${stdout}`)
  process.exit(1)
}
const packs = JSON.parse(stdout.slice(start))
const pack = Array.isArray(packs) ? packs[0] : packs[pkg.name]
const files = new Set(pack.files.map((file) => file.path))

const exportTargets = Object.values(pkg.exports).flatMap((target) =>
  typeof target === 'string' ? [target] : Object.values(target),
)
const entryPoints = [pkg.main, pkg.module, pkg.types, pkg['react-native'], pkg.source, ...exportTargets]
const required = [
  ...entryPoints.map((entry) => entry.replace(/^\.\//, '')),
  'lib/module/package.json',
  'lib/typescript/package.json',
  // npm packs these only from the package's own folder, not the repo root.
  'README.md',
  'LICENSE',
]
const missing = [...new Set(required)].filter((file) => !files.has(file))
const unwanted = [...files].filter((file) =>
  /(^|\/)(__tests__|__mocks__|__fixtures__)\/|^dist\/|^(babel|jest)\.config|^jest-setup|^tsconfig|^\.eslintrc/.test(file),
)

// npm's provenance and trusted publishing check this against the GitHub repo.
const noRepository = !pkg.repository?.url

for (const file of missing) console.error(`Missing from the package: ${file}`)
for (const file of unwanted) console.error(`Should not be published: ${file}`)
if (noRepository) console.error('package.json has no repository.url')
if (missing.length || unwanted.length || noRepository) process.exit(1)

console.log(
  `${pack.name}@${pack.version}: ${pack.entryCount} files, ${(pack.size / 1024).toFixed(1)} kB packed. Entry points, README and LICENSE present, no tests or configs.`,
)
