/**
 * Resolve the package-manager command used by scripts/release.mjs.
 *
 * npm and pnpm expose npm_execpath either as a JavaScript entry (for example
 * npm-cli.js or pnpm.cjs) or as a native executable (pnpm.exe). Only JS entries
 * may be launched with Node; a native executable must be spawned directly.
 */
export function packCommand(npmExecPath, options = {}) {
  const platform = options.platform ?? process.platform
  const nodeExecPath = options.nodeExecPath ?? process.execPath
  const destination = options.destination ?? 'dist'
  const args = ['pack', '--pack-destination', destination]
  const entry = typeof npmExecPath === 'string' ? npmExecPath.trim() : ''
  if (entry === '') {
    return {
      command: platform === 'win32' ? 'pnpm.cmd' : 'pnpm',
      args,
    }
  }
  if (/\.(?:cjs|mjs|js)$/i.test(entry)) {
    return { command: nodeExecPath, args: [entry, ...args] }
  }
  return { command: entry, args }
}
