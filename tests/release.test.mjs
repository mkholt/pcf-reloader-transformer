import { expect, it } from 'vitest'
import { parseTag, prepareRelease } from '../scripts/release.mjs'

it.each([
	['v2.0.0', '2.0.0', 'latest'],
	['v2.0.0-rc.1', '2.0.0-rc.1', 'next'],
	['v3.1.4-beta', '3.1.4-beta', 'next'],
	['v3.1.4-0', '3.1.4-0', 'next']
])('maps %s to the exact npm version and channel', (tag, version, channel) => {
	expect(parseTag(tag)).toEqual({ version, channel })
})

it.each(['2.0.0', 'v', 'vv2.0.0', 'v2.0', 'v02.0.0', 'v2.0.0-rc.01', 'v2.0.0+build', 'v2.0.0\n'])('rejects noncanonical tag %j', tag => {
	expect(() => parseTag(tag)).toThrow()
})

const history = [
	{ tag_name: 'v1.3.0', published_at: '2022-08-17', body: 'Historical notes' },
	{ tag_name: 'v2.0.0-rc.1', published_at: '2026-12-01', body: 'First candidate' }
]
const prepare = tag => prepareRelease(tag, history, 'owner/repo', previous => `Since ${previous}`, '2026-12-21T10:00:00Z')

it('stamps the changelog and retains previous releases without duplicating archived notes', () => {
	const { notes, changelog } = prepare('v2.0.0-rc.2')
	expect(notes).toContain('Since v2.0.0-rc.1')
	expect(changelog).toContain('## [2.0.0-rc.2](https://github.com/owner/repo/releases/tag/v2.0.0-rc.2) — 2026-12-21')
	expect(changelog).toContain(notes)
	expect(changelog).toContain('First candidate')
	expect(changelog).not.toContain('Historical notes')
})

it('compares stable releases against the last stable rather than an RC', () => {
	expect(prepare('v2.0.0').notes).toContain('/compare/v1.3.0...v2.0.0')
})

it('rejects a backwards move of a release channel', () => {
	expect(() => prepare('v1.2.0')).toThrow(/latest/)
	expect(() => prepare('v2.0.0-beta.1')).toThrow(/next/)
})
