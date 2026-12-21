import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import semver from 'semver'

// npm strips build metadata and normalizes some inputs. Never silently publish
// a different version from the tag the maintainer pushed.
export function parseTag(tag) {
	const version = tag.slice(1)
	if (!tag.startsWith('v') || semver.valid(version) !== version) {
		throw new Error(`Expected vMAJOR.MINOR.PATCH with an optional prerelease: ${tag}`)
	}
	return { version, channel: semver.prerelease(version) ? 'next' : 'latest' }
}

export function prepareRelease(tag, releases, repository, changes, date) {
	const { version, channel } = parseTag(tag)
	// 1.3.0 and earlier are already in the checked-in historical changelog.
	const history = releases.filter(({ tag_name }) =>
		semver.valid(tag_name) && semver.gte(tag_name, '1.3.0') && tag_name !== tag
	).sort((a, b) => semver.rcompare(a.tag_name, b.tag_name))
	// A stable release summarizes the entire cycle, not just changes since RC.
	const previous = history.find(({ tag_name }) => channel === 'next' || !semver.prerelease(tag_name))
	if (!previous || semver.lte(version, previous.tag_name)) {
		throw new Error(`Cannot advance ${channel} from ${previous?.tag_name} to ${tag}`)
	}
	const url = `https://github.com/${repository}`
	const range = `${previous.tag_name}...${tag}`
	const notes = [changes(previous.tag_name), `[Full comparison](${url}/compare/${range})`]
		.filter(Boolean).join('\n\n')
	const entries = [{ tag_name: tag, published_at: date, body: notes }, ...history]
	const changelog = entries.filter(entry => semver.gt(entry.tag_name, '1.3.0')).map(entry =>
		`## [${entry.tag_name.slice(1)}](${url}/releases/tag/${entry.tag_name}) — ${entry.published_at.slice(0, 10)}\n\n${entry.body ?? ''}`
	).join('\n\n')
	return { version, channel, notes, changelog }
}

if (import.meta.main) {
	const { GITHUB_REF_NAME, GITHUB_REPOSITORY, GITHUB_OUTPUT } = process.env
	const releases = readFileSync(0, 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
	const result = prepareRelease(GITHUB_REF_NAME, releases, GITHUB_REPOSITORY, previous =>
		execFileSync('git', ['log', '--first-parent', '--format=- %s (%h)', `refs/tags/${previous}..HEAD`],
			{ encoding: 'utf8' }).trim(), new Date().toISOString())
	const archive = readFileSync('CHANGELOG.md', 'utf8')
	writeFileSync('CHANGELOG.md', archive.replace('# Changelog', () => `# Changelog\n\n${result.changelog}`))
	writeFileSync('release-notes.md', result.notes + '\n')
	appendFileSync(GITHUB_OUTPUT, `version=${result.version}\nchannel=${result.channel}\n`)
}
