import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createReadStream, promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const origin = 'https://anisonpreviews.com';
const githubApi = 'https://api.github.com';

export async function fileManifest(directory) {
    const files = {};
    async function visit(relative) {
        const entries = await fs.readdir(path.join(directory, relative), { withFileTypes: true });
        for (const entry of entries) {
            const name = relative ? `${relative}/${entry.name}` : entry.name;
            const fullPath = path.join(directory, name);
            if (entry.isDirectory()) {
                await visit(name);
            } else if (entry.isFile()) {
                const hash = createHash('sha256');
                for await (const chunk of createReadStream(fullPath)) hash.update(chunk);
                files[name] = hash.digest('hex');
            } else {
                throw new Error(`Unsupported file in Pages artifact: ${name}`);
            }
        }
    }
    await visit('');
    return files;
}

export function changedFiles(previous, current) {
    return [...new Set([...Object.keys(previous), ...Object.keys(current)])]
        .filter(name => previous[name] !== current[name])
        .sort();
}

export function urlsForFiles(files) {
    const urls = new Set();
    for (const file of files) {
        if (/\.html?$/i.test(file) && file !== 'index.html') continue;
        const encoded = file.split('/').map(encodeURIComponent).join('/');
        urls.add(`${origin}/${encoded}`);
        if (file === 'index.html') {
            urls.add(`${origin}/`);
            urls.add(`${origin}/index`);
        }
    }
    return [...urls].sort();
}

export async function purgeFiles(urls, purge) {
    for (let i = 0; i < urls.length; i += 100) {
        await purge({ files: urls.slice(i, i + 100) });
        if (i + 100 < urls.length) {
            await new Promise(resolve => setTimeout(resolve, 150));
        }
    }
}

export async function purgeDeployment(previous, current, purge) {
    if (previous) {
        const changed = changedFiles(previous.files, current.files);
        const urls = urlsForFiles(changed);
        console.log(`Purging ${urls.length} URLs for ${changed.length} changed files.`);
        await purgeFiles(urls, purge);
    } else {
        console.log('No previous manifest: purging /data/ and the home page only.');
        console.log('Changed non-HTML assets cannot be identified without a baseline.');
        await purge({ prefixes: ['anisonpreviews.com/data/'] });
        await purgeFiles(urlsForFiles(['index.html']), purge);
    }
}

function required(name) {
    const value = process.env[name];
    if (!value) throw new Error(`Missing ${name}`);
    return value;
}

async function githubRequest(url, token) {
    const response = await fetch(url, {
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
        },
    });
    if (!response.ok) throw new Error(`GitHub API ${response.status}: ${url}`);
    return response;
}

async function githubJson(url, token) {
    return (await githubRequest(url, token)).json();
}

async function downloadArtifact(repoApi, artifactId, token, destination) {
    const response = await githubRequest(`${repoApi}/actions/artifacts/${artifactId}/zip`, token);
    await fs.writeFile(destination, Buffer.from(await response.arrayBuffer()));
}

async function latestManifest(repoApi, token, temporary) {
    for (let page = 1; ; page++) {
        const data = await githubJson(
            `${repoApi}/actions/artifacts?name=pages-cache-manifest&per_page=100&page=${page}`,
            token,
        );
        for (const artifact of data.artifacts) {
            if (artifact.expired) continue;
            const run = await githubJson(`${repoApi}/actions/runs/${artifact.workflow_run.id}`, token);
            if (run.status !== 'completed' || run.conclusion !== 'success' ||
                run.path !== '.github/workflows/purge-cache.yml' || run.event !== 'deployment_status') continue;
            const zip = path.join(temporary, 'manifest.zip');
            await downloadArtifact(repoApi, artifact.id, token, zip);
            const content = execFileSync('unzip', ['-p', zip, 'manifest.json'], { encoding: 'utf8' });
            const manifest = JSON.parse(content);
            if (manifest.version !== 1 || !Number.isFinite(Date.parse(manifest.deployedAt)) ||
                !manifest.files || typeof manifest.files !== 'object' || Array.isArray(manifest.files) ||
                !Object.values(manifest.files).every(value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value))) {
                throw new Error('Invalid saved Pages manifest');
            }
            for (const status of ['failure', 'cancelled']) {
                const runs = await githubJson(
                    `${repoApi}/actions/workflows/purge-cache.yml/runs?event=deployment_status&status=${status}&per_page=1`,
                    token,
                );
                if (runs.workflow_runs.some(item => item.created_at > artifact.created_at)) {
                    console.log(`A later purge workflow was ${status}; the saved baseline is unreliable.`);
                    return null;
                }
            }
            return manifest;
        }
        if (data.artifacts.length < 100) return null;
    }
}

async function deployedManifest(event, repoApi, token, temporary) {
    const deploymentUrl = new URL(event.deployment_status.log_url);
    const expectedPath = `/${process.env.GITHUB_REPOSITORY}/actions/runs/`;
    if (deploymentUrl.origin !== 'https://github.com' || !deploymentUrl.pathname.startsWith(expectedPath)) {
        throw new Error('Deployment status does not identify a GitHub Actions run');
    }
    const runId = deploymentUrl.pathname.slice(expectedPath.length).split('/')[0];
    if (!/^\d+$/.test(runId)) throw new Error('Invalid deployment run ID');
    const run = await githubJson(`${repoApi}/actions/runs/${runId}`, token);
    if (run.head_sha !== event.deployment.sha) throw new Error('Deployment run SHA does not match deployment');
    const artifacts = await githubJson(`${repoApi}/actions/runs/${runId}/artifacts?per_page=100`, token);
    const pages = artifacts.artifacts.filter(item => item.name === 'github-pages' && !item.expired);
    if (pages.length !== 1) throw new Error('Expected exactly one available GitHub Pages artifact');

    const zip = path.join(temporary, 'pages.zip');
    const archiveDir = path.join(temporary, 'archive');
    const siteDir = path.join(temporary, 'site');
    await fs.mkdir(archiveDir);
    await fs.mkdir(siteDir);
    await downloadArtifact(repoApi, pages[0].id, token, zip);
    execFileSync('unzip', ['-q', zip, '-d', archiveDir]);
    execFileSync('tar', ['-xf', path.join(archiveDir, 'artifact.tar'), '-C', siteDir]);
    const files = await fileManifest(siteDir);
    if (!files['index.html']) throw new Error('Pages artifact has no index.html');
    return {
        version: 1,
        deploymentId: event.deployment.id,
        deployedAt: event.deployment_status.created_at,
        files,
    };
}

export async function purgeCloudflare(payload, sleep = ms => new Promise(resolve => setTimeout(resolve, ms))) {
    const zone = required('CF_ZONE_ID');
    for (let attempt = 0; ; attempt++) {
        const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${encodeURIComponent(zone)}/purge_cache`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${required('CF_API_TOKEN')}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
        });
        if (response.status === 429 && attempt < 4) {
            const retryAfter = response.headers.get('retry-after');
            const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : null;
            const date = retryAfter && seconds === null ? Date.parse(retryAfter) : NaN;
            const delay = seconds !== null ? seconds * 1000 :
                Number.isFinite(date) ? date - Date.now() : Math.min(12000 * 2 ** attempt, 60000);
            if (delay > 300000) throw new Error('Cloudflare retry delay exceeds five minutes');
            const wait = Math.max(1000, delay);
            console.log(`Cloudflare rate limit reached; retrying in ${Math.ceil(wait / 1000)} seconds.`);
            await sleep(wait);
            continue;
        }
        const result = await response.json();
        if (!response.ok || result.success !== true) {
            throw new Error(`Cloudflare purge failed (${response.status}): ${JSON.stringify(result.errors)}`);
        }
        return;
    }
}

async function main() {
    const event = JSON.parse(await fs.readFile(required('GITHUB_EVENT_PATH'), 'utf8'));
    const repoApi = `${githubApi}/repos/${required('GITHUB_REPOSITORY')}`;
    const token = required('GH_TOKEN');
    const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'pages-purge-'));
    const previous = await latestManifest(repoApi, token, temporary);
    if (!Number.isFinite(Date.parse(event.deployment_status.created_at))) {
        throw new Error('Invalid deployment status timestamp');
    }
    if (previous && (previous.deployedAt > event.deployment_status.created_at ||
        previous.deploymentId === event.deployment.id)) {
        console.log('Deployment is already covered by a newer or identical manifest.');
        return;
    }
    const current = await deployedManifest(event, repoApi, token, temporary);
    await purgeDeployment(previous, current, purgeCloudflare);
    const manifestPath = path.join(temporary, 'manifest.json');
    await fs.writeFile(manifestPath, JSON.stringify(current));
    await fs.appendFile(required('GITHUB_OUTPUT'), `manifest=${manifestPath}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
}
