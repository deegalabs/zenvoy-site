import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { homedir, tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import {
  closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync,
  readdirSync, readFileSync, rmSync, statSync, writeFileSync
} from 'node:fs'
import { join, posix } from 'node:path'
import { build, config, dist, names, readable } from './build.mjs'

const files = () => readdirSync(dist, { recursive: true })
  .filter(path => statSync(join(dist, path)).isFile())
const read = path => readFileSync(join(dist, path), 'utf8')
// The one accepted sentence about later computers; every other use of the word fails.
const keyExchange = 'offers a post-quantum hybrid key exchange first'
const banned = /\bsecure\b|quantum|trustless|anonymous|untraceable|January|unhackable|production-ready|without showing who they are|—/i
const profile = 'https://x.com/'+config.xHandle
const explorer = /^https:\/\/testnet\.bscscan\.com\/address\/0x[\da-f]{40}$/i
const repositories = Object.values(config.repositories).filter(Boolean)
// Configured source links are allowed; any other mention of GitHub still fails.
const withoutSource = (html, urls = repositories) => html.replace(/<a\b[^>]*href="([^"]+)"[^>]*>[^]*?<\/a>/g,
  (link, url) => urls.includes(url) ? '' : link)
const robotTag = '<meta name="robots" content="noindex">'
const escapedUrl = url => url.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const downloadUrls = Object.values(config.desktopDownloads).filter(Boolean).map(escapedUrl)

function checkNames(html, settings) {
  assert.doesNotMatch(html, /<title\b[^>]*>[^]*?(?:<|&lt;)(?:t?span)\b[^]*?<\/title>/i, 'Markup in title')
  assert.doesNotMatch(html, /\s[\w:-]+\s*=\s*(?:"[^"]*|'[^']*)(?:<|&lt;)t?span\b/i, 'Markup in attribute')
  for (const [,code] of html.matchAll(/<code\b[^>]*>([^]*?)<\/code>/gi)) {
    assert.doesNotMatch(code, /(?:<|&lt;)t?span\b/i, 'Markup in code')
  }
  // Remove only correctly joined, gold names, then look through any
  // intervening inline tags for a spaced or unstyled occurrence.
  const family = RegExp.escape(names(settings, 'html').family)
  const body = html.split('<body')[1].replace(/<code\b[^>]*>[^]*?<\/code>/gi,'')
    .replace(new RegExp(family + '<(t?span) class="gold">(402|Pay)</\\1>', 'g'), '#')
    .replaceAll('@'+settings.xHandle, '')
    .replace(/<[^>]*>/g,'').replace(/&nbsp;|&#(?:32|160|xA0);/gi,' ')
  assert.doesNotMatch(body, new RegExp(family + '\\s*(402|Pay)'), 'Spaced or unstyled name')
}

build()
const output = files()
const pages = output.filter(path => path.endsWith('.html'))
const docsPages = pages.filter(page => page.startsWith('docs/'))
const script = 'assets/motion.js'
const searchScript = 'assets/search.js'
assert.deepEqual(output.filter(path => /\.[cm]?js$/i.test(path)).sort(), config.features.docs ? [script, searchScript] : [script])
if (config.features.docs) {
  const source = read(searchScript)
  const listed = source.match(/const guides = (\[.*\])\n/)[1]
  assert.doesNotMatch(source.replace(listed, ''), /innerHTML|outerHTML|insertAdjacentHTML|document\s*\.\s*write|DOMParser|fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|(?:import|Function)\s*\(|eval|localStorage|sessionStorage|indexedDB|cookie|location|URLSearchParams|\.\s*style\b/i)
  const guides = JSON.parse(listed)
  assert.deepEqual(guides.map(guide => guide.href.slice(1)+'index.html').sort(), output.filter(path => path.endsWith('index.html')).sort())
  for (const { title, text } of guides) assert(title && text.length > 100 && !/<\/?(?:p|div|span|a|li|dd|section)\b|&\w+;/.test(text), 'Search text of '+title)
}
const motion = read(script)
assert(motion.trim(), 'Empty motion script')
assert.match(motion, /\.animate\(/)
assert.match(motion, /prefers-reduced-motion/)
assert.match(motion, /visibilitychange/)
assert.doesNotMatch(motion, /innerHTML|outerHTML|insertAdjacentHTML|document\s*\.\s*write|DOMParser|fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|(?:import|Function)\s*\(|eval|localStorage|sessionStorage|indexedDB|cookie|location|URLSearchParams|\.\s*style\b/i)
for (const name of Object.values(names(config))) assert(!motion.includes(name))
// Browsers receive the same rules from the page and from the host.
const pagePolicy = read('index.html').match(/Content-Security-Policy" content="([^"]+)"/)[1].split('; ')
const hostPolicy = JSON.parse(readFileSync(join(import.meta.dirname, '../vercel.json'), 'utf8'))
  .headers[0].headers.find(({ key }) => key === 'Content-Security-Policy').value.split('; ')
assert.deepEqual(hostPolicy.sort(), [...pagePolicy, "frame-ancestors 'none'"].sort(), 'The two content policies differ')
const titles = new Set()
for (const page of pages) {
  const html = read(page)
  checkNames(html, config)
  for (const tag of ['h1','main','header','footer','title']) {
    assert.equal(html.match(new RegExp('<'+tag+'[ >]', 'g'))?.length, 1, page+' '+tag)
  }
  let level = 0
  for (const [, heading] of html.matchAll(/<h([1-6])\b/g)) {
    assert(Number(heading) <= level + 1, 'Heading skipped in ' + page)
    level = Number(heading)
  }
  assert(html.includes('href="#content"') && html.includes('by DeegaLabs'))
  assert.equal(html.includes(robotTag), config.noindex !== false)
  assert.equal(/rel="canonical"|og:url/.test(html), config.noindex === false && page !== '404.html')
  const title = html.match(/<title>([^<]+)</)[1], summary = html.match(/<meta name="description" content="([^"]+)"/)[1]
  assert(title.length <= 70 && !titles.has(title), page+' title: '+title)
  assert(summary.length <= 170 && !titles.has(summary), page+' description: '+summary)
  titles.add(title).add(summary)
  assert.match(html, /http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; connect-src 'none'; script-src 'self'"/)
  const src = posix.relative(posix.dirname(page), script)
  const scripts = [`<script defer src="${src}"></script>`]
  if (config.features.docs && page.startsWith('docs/')) scripts.push(scripts[0].replace('motion.js', 'search.js'))
  assert.deepEqual(html.match(/<script\b[^>]*>[^]*?<\/script>/gi), scripts)
  assert.equal(html.match(/<script\b/gi).length, scripts.length)
  // The SDK and JSON examples use the literal /premium/report path.
  assert.doesNotMatch(html.replaceAll('/premium/report"', '"'), /product\s+default|receive\s+ZEC|\bdaily limit\b|\breport\b|invoice code|\bsecure\b/i)
  const footer = html.split('<footer>')[1].split('</footer>')[0]
  const plain = footer.replace(/<[^>]*>/g,'').replace(/\s+/g,' ')
  const resource = {'402/index.html':'Required setup','pay/index.html':'What works today'}[page]
  if (!resource) assert(plain.includes('Testnet only.'))
  for (const text of ['Your agent asks. Your rules decide.', 'Products','Understand',
    ...(resource ? ['Resources',resource] : ['Status','Not audited by a third party. Do not use real funds.']),
    'by DeegaLabs', 'Back to top']) {
    assert(plain.includes(text), page+' footer: '+text)
  }
  assert.equal(html.split(`href="${profile}"`).length, 2, page+' X profile link')
  assert(footer.includes(`href="${profile}" rel="noopener noreferrer"`))
  assert.doesNotMatch(withoutSource(footer), /mailto:|github|\b20\d\d\b/i)
  const guide = config.features.docs && ({'402/index.html':'402/first-payment/','pay/index.html':'pay/sale/'})[page]
  for (const path of ['/402/','/pay/','/#questions', '/pay/#privacy','/402/#isolation','/docs/'+(guide || ''),'#top']) assert(footer.includes(path + '"'))
  assert.doesNotMatch(html, /<(?:base|style|form|iframe|object|embed|audio|video|image)\b|\s(?:on\w+|style|ping|action|poster|background)\s*=|http-equiv="refresh"|\.dc\.html|{{/i)
  // A single local candidate for the phone preview is the only allowed srcset.
  const candidates = [...html.matchAll(/\ssrcset\s*=\s*("[^"]*")?/gi)].map(m => m[1])
  assert.deepEqual(candidates, page === '402/index.html' && config.features.desktop
    ? ['"../assets/desktop-narrow.webp"'] : [])
}

// Only the two explorers, checkout and configured downloads may leave the site.
// Nothing in this test opens a connection.
function checkLinks(features, load = read) {
  const output = files()
  const base = escapedUrl(config.baseUrl.replace(/\/$/, ''))
  const explorers = new Set()
  const ids = new Map()
  const graph = new Map()
  let links = 0
  for (const page of output.filter(file => file.endsWith('.html'))) {
    const html = load(page)
    const list = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1])
    assert.equal(list.length, new Set(list).size, 'Duplicate ID in ' + page)
    ids.set(page, new Set(list))
    if (page.startsWith('docs/')) graph.set(page, new Set())
  }
  function local(from, url) {
    assert(url && url !== '#' && !/^(?:[\w+.-]+:|\/\/)|[\\\s]/.test(url), from+' '+url)
    const [path, fragment] = url.split('#')
    let target = path ? posix.resolve('/', posix.dirname(from), path).slice(1) : from
    if (path.endsWith('/')) target = posix.join(target, 'index.html')
    assert(output.includes(target), 'Missing file from '+from+' to '+url)
    if (fragment) assert(ids.get(target)?.has(fragment), 'Missing ID from '+from+' to '+url)
    return target
  }
  for (const path of output.filter(file => /\.(css|html)$/.test(file))) {
    const source = load(path)
    assert.doesNotMatch(path === 'docs/visibility/index.html' ? source.replace(keyExchange, '') : source, banned, 'Banned wording in '+path)
    assert.doesNotMatch(source, /@import|image-set\(|\.dc\.html/i)
    for (const [, url] of source.matchAll(/url\(\s*['"]?([^'")\s]+)['"]?\s*\)/gi)) local(path, url)
    for (const [, tag, attr, , url] of source.matchAll(/<(\w+)\b[^>]*?\s(href|src|srcset)\s*=\s*(["'])(.*?)\3/gi)) {
      if (tag === 'a' && attr === 'href') {
        links++
        if (url === profile || repositories.includes(url)) continue
        if (['pay/index.html','docs/pay/contracts/index.html'].includes(path) && explorer.test(url)) {
          explorers.add(url)
          assert(source.includes('<code>'+url.split('/').at(-1)+'</code>'))
          continue
        }
        if (path === 'pay/index.html' && url === config.checkoutUrl) continue
        if (path === '402/index.html' && features.desktop && features.desktopDownload && downloadUrls.includes(url)) continue
        const target = local(path, base && url.startsWith(base+'/') ? url.slice(base.length) : url)
        if (path.startsWith('docs/') && target.startsWith('docs/')) graph.get(path).add(target)
        continue
      }
      local(path, url)
    }
  }
  assert.equal(explorers.size, 2)

  const start = 'docs/index.html'
  const reached = new Set([start])
  for (const page of reached) {
    for (const target of graph.get(page)) reached.add(target)
  }
  for (const page of graph.keys()) assert(reached.has(page), 'Orphaned article: '+page)
  const slugs = features.docs ? [
    'how-it-works','visibility','terms','402/first-payment','402/isolated-install','402/docker',
    '402/spending-rules','402/pause','402/api','402/errors','402/agent',
    ...(features.desktop ? ['402/desktop'] : []),
    'pay/sale','pay/invoice-states','pay/checkout','pay/contracts'
  ] : []
  const expected = [start,...slugs.map(slug => 'docs/'+slug+'/index.html')]
  assert.deepEqual([...ids.keys()].sort(), [...expected,'402/index.html','404.html','index.html','pay/index.html'].sort())
  const agent = load('402/index.html')
  assert.equal(agent.includes('/docs/402/desktop/'), features.docs && features.desktop)
  if (!features.docs) {
    assert.match(load(start), config.repositories.agent || config.repositories.shop
      ? /The documentation is not public yet/ : /The code repositories and documentation are not public yet/)
    assert.match(load(start), /mock dollar token payouts in the hackathon demo/i)
    return links
  }
  const url = page => base + '/' + posix.dirname(page) + '/'
  for (const [i,page] of expected.entries()) {
    const html = load(page)
    assert.doesNotMatch(withoutSource(html), /zcash-faucet|github\.com|docs-src|\bADR-?\d+|\b[A-Z]{2,}-\d{2,}\b/i, page)
    const stage = html.match(/<div class="doc-stage">([^]*?)<\/div>/)?.[1] ?? ''
    assert(stage.includes(config.networkStage), 'Missing stage in '+page)
    assert.match(stage, /pre-alpha|in development|preview/i)
    const aside = html.split('<aside>')[1].split('</aside>')[0]
    const current = [...aside.matchAll(/href="([^"]+)" aria-current="page"/g)].map(match => match[1])
    assert.deepEqual(current, [url(page),url(page)], page)
    assert(html.includes('rel="prev" href="'+url(expected.at(i-1))+'"'), page)
    assert(html.includes('rel="next" href="'+url(expected[i+1] ?? start)+'"'), page)
    assert.equal(html.match(/source is not public yet/gi)?.length ?? 0, i === 0 && !(config.repositories.agent && config.repositories.shop) ? 1 : 0)
    if (!features.desktop) assert.doesNotMatch(html, /Desktop app|#desktop/i)
  }
  const doors = load(start).split('class="doors">')[1].split('</div>')[0]
  assert.deepEqual([...doors.matchAll(/<a href="([^"]+)"/g)].map(match => match[1]),
    [base+'/docs/402/first-payment/',base+'/docs/pay/sale/'])
  assert.match(doors, /I run an agent[^]*I run a shop/)
  assert.match(load('docs/402/first-payment/index.html'), /public testnet faucet/)
  if (features.desktop) assert.match(load('docs/402/desktop/index.html'), /\/402\/#desktop"/)
  const matrix = html => html.match(/<table [^]*?<\/table>/)?.[0]
  assert.equal(matrix(load('docs/visibility/index.html')), matrix(load('pay/index.html')))
  return links
}

const links = checkLinks(config.features)
assert.equal(read('pay/index.html').includes('See the demo checkout'), config.checkoutUrl !== null)
console.log(`PASS  ${pages.length} pages, ${links} links, IDs, anchors, headings, local resources, CSP and indexing`)
for (const [page, stage] of [['index.html', /Pre-alpha[^]*Testnet, in development/], ['402/index.html',/Pre-alpha/], ['pay/index.html',/In development/]]) {
  const html = read(page)
  for (const phrase of [stage,/Testnet only/,/Not audited by a third party/,/Do not use real funds/]) {
    assert.match(html, phrase)
  }
}
const agent = read('402/index.html')
const words = html => html.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()
const section = id => agent.split('id="'+id+'">')[1].split('</section>')[0]
const flow = section('flow')
assert.doesNotMatch(withoutSource(agent), /Build from source|Do you sell pages|class="(?:summary|picker)"|github/i)
assert.match(agent, /href="#isolation">See what a hijacked agent can do/)
const state = 'Pre-alpha. Testnet only. Not audited by a third party. Do not use real funds.'
assert(words(agent).includes(state))
for (const phrase of state.split('. ').slice(0,3)) assert.equal(agent.split(phrase).length,2)
assert.equal(flow.match(/<li>/g)?.length,3)
assert.equal(flow.match(/href="[^"]*\/#purchase"/g)?.length,1)
for (const fact of ['HTTP 402 means payment is required.', 'price and payment details use the x402 format',
  '24-hour limit', 'A failed check stops the payment.', 'shielded Zcash (ZEC)',
  'Shielding hides the amount from public view.', 'a program that runs in the background',
  'No public seller has been tested.']) assert.equal(words(flow).split(fact).length,2,fact)


const isolation = section('isolation')
const picture = isolation.split('<figure id="accounts">')[1].split('</figure>')[0]
const setup = words(picture.split('<figcaption id="setup">')[1])
for (const condition of [
  'This holds only with this setup.',
  'The daemon holds the spending key, which authorizes payments. The agent can pay without access to that key.',
  'Use native Linux, not WSL, macOS or Windows.',
  'The agent runs under its own account. That account is not the daemon\'s account and not the account you log in with.',
  'It has no path to root: no sudo or doas rights and no control of Docker or another container runtime.',
  "It cannot read the daemon's logs.",
  'The daemon and its scripts are installed from a folder only root can write.',
  'The Docker Compose setups are outside this claim.'
]) assert(setup.includes(condition), 'Missing setup condition: '+condition)
assert.match(picture,/Agent's account[^]*Daemon's account/)
const attempts = picture.split('<div class="attempt').slice(1)
assert.equal(attempts.length,5)
for (const [i, [action, outcome, target]] of [
  ['Read the spending key','The agent account cannot read the spending key.', 'Spending key'],
  ['Raise the limit','Only the owner sets limits. The agent cannot raise them.', 'Limits'],
  ['Erase the spending record','The daemon records spending. The agent cannot reset its spending history.', 'Spending record'],
  ['Edit the saved address',"The saved address sits in the daemon's account. A request with a different address is refused.",'Saved payment address'],
  ['Spend the allowance','The agent can spend its full allowance.', 'ZEC payment']
].entries()) {
  for (const label of [action,outcome,i === 4 ? 'your rules' : 'blocked',target]) assert(words(attempts[i]).includes(label),label)
  assert.equal(picture.split(outcome).length,2)
}
for (const fact of ['20 of 20','one run of the isolation demo script on one cloud virtual machine running native Linux on 2026-11-24',
  'About 1.8 s','i7-8750H under WSL2 with the proving key already loaded','1.7 s (median of 5 runs on the same machine)',
  '25.9 s','Median of 20 testnet runs with the seller on the same Ryzen 7 5700X3D machine','2026-11-20']) assert(words(section('evidence')).includes(fact),fact)
assert.match(words(section('limits')), /The seller sees the request.[^]*You can pause new payments. You cannot recall a payment once the daemon sends it./)
console.log('PASS  Three purchase scenes, five attempts, required setup, evidence and limits')

function once(html, fact) {
  assert.equal(words(html).split(fact).length, 2, 'Missing or repeated: '+fact)
}

function checkDesktop(settings) {
  const home = read('index.html')
  const agent = read('402/index.html')
  if (!settings.features.desktop) {
    assert.doesNotMatch(home + agent, /Desktop app|#desktop|id="desktop"|desktop-(?:wide|narrow)|Not available yet|Download for/i)
    return
  }
  const base = escapedUrl(settings.baseUrl.replace(/\/$/, ''))
  const cards = home.split('class="products grid">')[1].split('<section id="questions">')[0]
  const agentCard = cards.split('href="'+base+'/pay/"')[0]
  once(home, 'Desktop app in preview')
  assert(agentCard.includes('href="'+base+'/402/#desktop">Desktop app in preview</a>'))
  assert.doesNotMatch(cards, /<a\b[^>]*>(?:(?!<\/a>)[^])*<a\b/, 'Nested card links')
  const afterFlow = agent.split('<section id="flow">')[1].split('</section>')[1]
  assert.match(afterFlow, /^\s*<section id="desktop">\s*<h2>Desktop app<\/h2>/)
  assert.equal(agent.match(/href="#desktop">Desktop app<\/a>/g)?.length, 2, 'Both section menus')
  const section = withoutSource(agent.split('<section id="desktop">')[1].split('</section>')[0])
  const guide = '<a class="cue" href="'+base+'/docs/402/desktop/">Guide to the preview screens</a>'
  assert.equal(section.includes(guide), settings.features.docs)
  const preview = section.replace(guide,'')
  once(preview, 'Preview, sample data')
  once(preview, 'A window for the owner of the agent: see payments and refusals, read the spending rules and pause new payments.')
  once(preview, 'The app is a preview with sample data. It does not connect to '+names(settings).agent+' yet, and the installable version has not been built.')
  assert.match(preview, /<source [^>]*srcset="\.\.\/assets\/desktop-narrow\.webp" width="840" height="1520"/)
  assert.match(preview, /<img src="\.\.\/assets\/desktop-wide\.webp" width="2560" height="1600" loading="lazy"\s+alt="[^"]*preview with sample data/i)
  assert.doesNotMatch(preview, /<button\b|role="button"/)
  if (!settings.features.desktopDownload) {
    assert.doesNotMatch(preview, /downloads|Not available yet|Download for|<a\b|Linux|Windows|macOS/)
    return
  }
  const items = [...preview.matchAll(/<li>([^]*?)<\/li>/g)].map(m => m[1])
  assert.equal(items.length, 3)
  for (const [i, name] of ['Linux','Windows','macOS'].entries()) {
    const url = settings.desktopDownloads[name.toLowerCase()]
    const item = items[i]
    assert.match(item, /<svg aria-hidden="true"/)
    if (url === null) {
      assert.doesNotMatch(item, /<a\b|href=|tabindex=/i, name+' must have no download control')
      assert.equal(words(item), name+' Not available yet')
    } else {
      assert.equal(words(item), 'Download for '+name)
      assert(item.includes('href="'+escapedUrl(url)+'">Download for '+name+'</a>'))
    }
  }
  assert.equal([...preview.matchAll(/<a\b/g)].length, Object.values(settings.desktopDownloads).filter(Boolean).length)
}

const closed = { organization:null, agent:null, desktop:null, shop:null }
const opened = Object.fromEntries(Object.keys(closed).map(key =>
  [key, 'https://github.com/example' + (key === 'organization' ? '' : '/' + key)]))
const holds = (page, url) => read(page).includes('href="'+url+'"')
try {
  build({ ...config, repositories:closed })
  for (const page of files().filter(file => file.endsWith('.html'))) assert.doesNotMatch(read(page), /github/i, page)
  // One repository opens at a time, and only its own pages change.
  const places = {
    organization: page => page.endsWith('.html'),
    agent: page => page === '402/index.html' || /^docs\/402\/(?!desktop)/.test(page),
    desktop: page => page === '402/index.html' || page === 'docs/402/desktop/index.html',
    shop: page => page === 'pay/index.html' || page.startsWith('docs/pay/')
  }
  const all = { ...config.features, docs:true, desktop:true }
  for (const [key, belongs] of Object.entries(places)) {
    build({ ...config, features:all, repositories:{ ...closed, [key]:opened[key] } })
    for (const page of files().filter(file => file.endsWith('.html'))) {
      assert.equal(holds(page, opened[key]), belongs(page), key+' source link in '+page)
      assert.doesNotMatch(withoutSource(read(page), [opened[key]]), /github/i, page)
    }
    const status = words(read('docs/index.html'))
    const { agent, shop } = names(config)
    assert(status.includes(key === 'agent' ? 'The '+agent+' source is public. The '+shop+' source is not public yet.'
      : key === 'shop' ? 'The '+shop+' source is public. The '+agent+' source is not public yet.'
      : 'The source is not public yet.'))
  }
  build({ ...config, features:all, repositories:opened })
  assert.match(read('docs/index.html'), /The source is public\./)
  for (const agent of ['http://github.com/example/agent', 'https://github.com/example', 'https://example.invalid/a/b', '#', false]) {
    assert.throws(() => build({ ...config, repositories:{ ...closed, agent } }), /GitHub address/)
  }
  assert.throws(() => build({ ...config, repositories:{ ...closed, typo:null } }), /Unknown repository/)
  console.log('PASS  Source links hidden by default, opened one by one, and source status text')
} finally {
  build()
}

const unavailable = { linux:null, windows:null, macos:null }
const available = {
  linux:'https://example.invalid/linux?a=1&b=2',
  windows:'https://example.invalid/windows',
  macos:'https://example.invalid/macos'
}
try {
  checkDesktop(config)
  for (const docs of [false,true]) {
    for (const desktop of [false,true]) {
      const features = { ...config.features, docs, desktop }
      build({ ...config, features })
      checkLinks(features)
    }
  }
  console.log('PASS  Docs on/off × desktop on/off, links, menus, reading order, reachability and shared table')
  // Perturb the generated pages in memory. Each defect must fail for its own reason.
  const enabled = { ...config.features, docs:true, desktop:true }
  const broken = change => () => checkLinks(enabled, file => change(read(file), file))
  assert.throws(broken(html => html.replaceAll('/docs/terms/', '/docs/missing/')), /Missing file/)
  assert.throws(broken(html => html.replaceAll('/docs/terms/', '/docs/')), /Orphaned article/)
  assert.throws(broken((html, file) => file === 'docs/index.html' ? html+'<p>secure</p>' : html), /Banned wording/)
  assert.throws(() => build({ ...config, features:{ ...enabled, docs:'false' } }), /boolean/)
  console.log('PASS  Rejected broken link, orphaned article, banned wording and invalid docs flag')
  for (const [desktop, desktopDownload, desktopDownloads] of [
    [false,false,unavailable], [false,true,available], [true,false,available],
    [true,true,unavailable], [true,true,available], [true,true,{ ...available, windows:null }]
  ]) {
    const settings = { ...config, features:{ ...config.features, desktop, desktopDownload }, desktopDownloads }
    build(settings)
    checkDesktop(settings)
  }
  assert.throws(() => build({ ...config, features:{ ...config.features, typo:true } }), /Unknown feature flag/)
  assert.throws(() => build({ ...config, features:{ ...config.features, desktop:'false' } }), /boolean/)
  for (const linux of ['http://example.invalid/app', '#', 'https://', false]) {
    assert.throws(() => build({ ...config, desktopDownloads:{ ...unavailable, linux } }), /HTTPS/)
  }
  console.log('PASS  Desktop flags, section menus, home link, preview, null and HTTPS downloads, no dead controls, invalid settings refused')
} finally {
  build()
}

const pay = read('pay/index.html')
const shop = names(config).shop
const paySection = id => pay.split('<section id="'+id+'">')[1]?.split('</section>')[0] ?? ''
assert.doesNotMatch(pay, /the agent would pay|How the shop would be paid|Do your buyers use agents/i)

once(pay, 'Sell pages for shielded Zcash. Deliver each one once.')
once(pay, shop+' would give your shop an invoice, match the payment and tell your server when to release the page.')
once(pay, 'In development. Testnet only. Not audited by a third party. Do not use real funds.')
once(pay, 'The fixed demo rate is not a market price.')
const invoice = pay.match(/<figure class="invoice">([^]*?)<\/figure>/)?.[1] ?? ''
assert(invoice.includes('aria-label="Demo invoice, Testnet. Market page, Example shop. $2.00, 0.0400 ZEC."'), 'Missing invoice description')
assert.deepEqual([...invoice.matchAll(/<text\b[^>]*>(.*?)<\/text>/g)].map(m => m[1]),
  ['Demo invoice','Testnet','Market page','Example shop','$2.00','0.0400 ZEC'])

const sale = paySection('sale')
for (const scene of [flow,isolation,sale]) {
  assert.equal(scene.match(/<button class="transport" aria-label="Pause" hidden>/g)?.length,1)
}
const stops = sale.split('<ol class="stops">')[1]?.split('</ol>')[0] ?? ''
assert.deepEqual([...stops.matchAll(/<h3>(.*?)<\/h3>/g)].map(m => m[1]), ['Issued','Payment seen','Delivered'])
const payout = sale.split('<div class="payout">')[1]?.split('<div class="sale-notes">')[0] ?? ''
once(payout,'Then the shop is paid')
once(payout,'Being built')
once(payout,'Mock token payout to shop queued')
for (const fact of [
  'Your shop would reply with an invoice and HTTP 402 (payment required).',
  shop+' would read the Zcash network and check the amount and invoice memo.',
  'Your server would check permission and release the page once.',
  'A message on the checkout page would not grant access.',
  'Delivery would not wait for payout. If the payment never confirmed, the shop would get no payout for the delivered page.',
  'The DeegaLabs team would hold the ZEC and pay the shop from its own supply of mock tokens on BSC testnet.',
  'The shop would rely on the team to pay.',
  'There would be no refunds. Late payments, underpayments and overpayments would be reported.'
]) once(sale,fact)
const today = paySection('today')
assert.match(today, /Deployed[^]*Simulated[^]*Not running yet/)
for (const fact of [
  'The settlement contract and the mock dollar token are on BSC testnet.',
  'Their source code is verified on BscScan.',
  'The team sent one test payout by hand. No Zcash payment has triggered a payout yet.',
  'The checkout runs locally with sample invoices and stand-in wallets. It opens no wallet and sends nothing.',
  'A buyer could use a Zcash wallet without an AI agent.', 'Payment with a wallet has not been tested yet.',
  'The invoice service would issue and track invoices. A program called the block watcher would look for Zcash payments.',
  'No shop uses '+shop+' yet.', 'have not run together end to end.'
]) once(today,fact)
for (const question of ['What fees would apply?', 'Where would the exchange rate come from?']) once(paySection('undecided'),question)
console.log('PASS  Demo invoice, conditional sale, custody, separate payout, status, checkout and two explorers')

// Independent of the template. Check each marked fact in its own column,
// including cells that contain both visible and hidden information.
const privacy = paySection('privacy')
const columns = ['Amount','What was bought','Buyer identity']
const identity = 'The shielded payment hides the buyer’s Zcash address and balance.'
const seen = text => ['seen',text]
const hidden = text => ['hidden-detail',text]
const viewers = [
  ['Agent', [seen('Price in ZEC and transaction ID.')], [seen('The requested page and its contents.')],
    [seen('The agent would act for its owner.')]],
  ['Owner', [seen('Full amount in the payment record.')], [seen('Site and page in the payment record.')],
    [seen('The owner is the buyer.')]],
  ['Shop', [seen('Price and mock token payout.')], [seen('The page it sells.')],
    [seen('The shop would see the request’s network address (IP address).'), hidden(identity)]],
  ['DeegaLabs as '+shop+' operator', [seen('ZEC amount, payment time, shop and invoice memo.')],
    [seen('A fingerprint of the request. The team could compare it with guessed page addresses.')], [hidden(identity)]],
  ['Zcash server used by '+names(config).agent, [hidden('Hidden.')], [hidden('Hidden.')],
    [seen('It sees the sending time. It sees the IP address unless the owner uses Tor; a paid request over Tor is untested.')]],
  ['Public on Zcash', [hidden('Hidden.'),seen('The time and fee are visible.')],
    [hidden('Hidden, including the invoice memo.')], [hidden('Hidden, including the buyer’s Zcash address.')]],
  ['Public on BSC testnet', [seen('Mock token amount, shop address and payout time.')],
    [hidden('Hidden.'),seen('The contract would publish the invoice ID.')],
    [hidden('Hidden.'),seen('The address belongs to the shop.')]]
]
assert.match(privacy, /<div class="viewers" role="group" aria-label="Who sees what" hidden>\s*<button aria-pressed="true">All viewers<\/button>/)
assert.match(privacy, /aria-live="polite" aria-atomic="true"/)
assert.deepEqual([...privacy.matchAll(/scope="col">(.*?)<\/th>/g)].map(m => m[1]),['Who',...columns])
for (const pattern of [/<th scope="row">(.*?)<\/th>([^]*?)<\/tr>/g, /<details open><summary>(.*?)<\/summary>([^]*?)<\/details>/g]) {
  const rows = [...privacy.matchAll(pattern)]
  assert.deepEqual(rows.map(m => words(m[1])),viewers.map(v => v[0]),'Missing or incorrect viewer')
  rows.forEach(([,label,html],i) => {
    if (html.includes('<dl>')) assert.deepEqual([...html.matchAll(/<dt>(.*?)<\/dt>/g)].map(m => m[1]),columns)
    const cells = [...html.matchAll(/<[td]d>([^]*?)<\/[td]d>/g)]
    assert.equal(cells.length,3,words(label)+' columns')
    cells.forEach(([,cell],j) => {
      const facts = [...cell.matchAll(/<span class="([^"]+)">(.*?)<\/span>/g)].map(m => m.slice(1))
      assert.deepEqual(facts,viewers[i][j+1],words(label)+' / '+columns[j])
    })
  })
}
once(privacy,'Linking a payout to a purchase')
once(privacy,'The amount and time could link the public payout to a Zcash payment or an observed request.')
once(privacy,'Anyone with the invoice key (the ID stored by the contract), the invoice memo or its digital fingerprint could identify the exact payout.')
once(privacy,'A payout alone would not prove delivery.')
once(privacy,'A checkout host would see the visitor’s IP address. What an outside wallet reveals about its funds still needs testing.')
assert.equal(privacy.match(/paid request over Tor/g)?.length,2)
console.log('PASS  Seven viewers, 21 cells, per-fact markers, mobile disclosures and caveats')

const home = read('index.html')
const player = home.match(/<section id="purchase"[^>]*>[^]*?<\/section>/)?.[0]
assert(player)
const css = read('assets/style.css')
assert.doesNotMatch(css, /100vw|\.(?:beats|switches|watch|controls|detailed)\b/)
assert.doesNotMatch(motion, /\b(?:wheel|scroll|scrollY|Replay)\b/)
assert.doesNotMatch(home, /Watch one purchase|role="switch"|Technical view|id="(?:limits|audience)"/)
assert.match(home, /I run an agent[^]*I run a shop[^]*id="purchase"[^]*class="products grid"[^]*id="questions"/)
const questions = home.split('<section id="questions">')[1].split('</section>')[0]
assert.match(questions, /<h2>Questions<\/h2>/)
const answers = [...questions.matchAll(/<details>\s*<summary>(.*?)<\/summary>\s*<p>(.*?)<\/p>/g)]
assert.deepEqual(answers.map(([,q,a]) => [q,words(a)]), [
  ['Who is it for?', 'People who run agents, and shops that sell reports, data, news or APIs. On a public ledger, anyone can read who paid whom and how much. A shielded Zcash payment keeps that off the public ledger.'],
  ['Can I use real money?', 'Not yet. Testnet only. Not audited by a third party. Do not use real funds.'],
  ['Do I need both products?', `No. ${names(config).agent} is for the person who owns the agent. ${shop} is for the shop, and a buyer could pay it from a Zcash wallet without an AI agent. The two products have not run together end to end.`],
  ['Who can see the payment?', "The public Zcash ledger shows that a transaction happened, its time and its fee. It does not show the amount, the buyer's address or the memo. The shop still sees the request and its IP address."],
  ['What if the agent is hijacked?', 'With the required setup, it cannot read the spending key, raise your limits, erase the spending record or change a saved address. It can still spend what your limits allow.'],
  ['How would the shop be paid?', 'In the first demo, the DeegaLabs team would hold the test ZEC and pay the shop in test dollars with no value. That payout would be public on BNB Chain testnet. The automatic payout does not exist yet.']
])
assert.match(questions, /\/pay\/#privacy">See who sees what<\/a>[^]*\/402\/#setup">See the required setup<\/a>/)
assert.doesNotMatch(player, /aria-live|role="status"/)
assert.match(player, /class="readout" aria-hidden="true"/)
assert.match(player, /Point at or tap an object to see its technology\./)
assert.equal(player.match(/<button\b/g).length, 7)
const beats = ['Ask','Ask','Charge','Charge','Charge','Check','Pay','Pay', ...Array(7).fill('Deliver')]
const list = player.match(/<ol id="steps"[^>]*>([^]*?)<\/ol>/)?.[1]
assert(list)
const rows = [...list.matchAll(/<li ([^>]+)>\s*<b>(\w+)<\/b> <span>([^]*?)<\/span><\/li>/g)]
  .map(([,fields,title,copy],i) => {
    const row = Object.fromEntries([...fields.matchAll(/data-(\w+)="([^"]+)"/g)].map(m => m.slice(1)))
    assert.equal(beats[i], title)
    assert(row.caption && copy.trim() && +row.ms > 0)
    return row
  })
assert.deepEqual(rows.map(r => r.cargo), [
  'request','request','request','invoice','price','checks','coin','request',
  'request','search','stamp','page','page','confirm','token'
])
const duration = rows.reduce((total,r) => total + Number(r.ms),0)
assert(duration >= 12000 && duration <= 16000)
assert.match(list, /402: pay first[^]*24-hour limit[^]*shielded Zcash \(ZEC\)[^]*invoice address[^]*three Zcash confirmations[^]*mock dollar token/)
assert.deepEqual(rows.filter(r => r.cargo === 'coin').map(r => [r.cargo,r.from,r.to]), [['coin','wallet','network']])
assert.deepEqual(rows.slice(-3).map(r => r.to), ['buyer','checkout','bank'])
for (const form of ['wide','phone']) {
  const svg = player.split('class="world '+form+'"')[1].split('</svg>')[0]
  const nodes = new Map([...svg.matchAll(/transform="translate\((\d+) (\d+)\)" data-node="(\w+)"/g)]
    .map(([,x,y,key]) => [key,x+','+y]))
  assert.equal(nodes.size, 6)
  const paths = [...svg.matchAll(/data-route="(\w+)" data-from="(\w+)" data-to="(\w+)">([^]*?)<\/g>/g)]
  for (const [,id,from,to,group] of paths) {
    const lines = [...group.matchAll(/points="([^"]+)"/g)].map(m => m[1])
    assert.equal(lines.length,3)
    assert.equal(new Set(lines).size,1)
    const points = lines[0].split(' ')
    assert.equal(points[0], nodes.get(from), id)
    assert.equal(points.at(-1), nodes.get(to), id)
  }
  assert.deepEqual(paths.filter(m => m[1] === 'pay').map(m => m.slice(2,4)), [['wallet','network']])
  assert.deepEqual(paths.filter(m => m[1] === 'settle').map(m => m.slice(2,4)), [['checkout','bank']])
  for (const {from,to,cargo} of rows) {
    if (from !== to) assert(paths.some(([, ,a,b]) => (a === from && b === to) || (a === to && b === from)), cargo)
  }
  assert.equal(svg.match(/data-piece="coin"/g)?.length,1)
  for (const tag of ['MCP or SDK','Rust daemon','HTTP 402, x402 v2','Zcash Ironwood, Halo 2 proof',
    'viewing key, cannot spend','Settlement contract, mock dollar',
    "the agent's wallet",'buys for its owner','Pay first','sender and amount stay hidden',
    'would confirm the payment for the shop','BNB Chain testnet','test dollars for the shop']) {
    assert(svg.replace(/<\/text><text y="\d+">/g,' ').includes(tag), 'Missing tag '+tag)
  }
}
assert.match(list, /data-caption="Being built\.[^"]+"[^]*Being built\. After delivery/)
assert.doesNotMatch(player.split('<p class="readout"')[0],/Being built/)
const receipt = html => html.match(/<use href="#receipt" transform="scale\(\.68\)[^]*?PAID<\/text><\/g><\/g>/g)
assert.equal(receipt(player)?.length,2)
assert.deepEqual(receipt(sale),receipt(player))
const suppressed = css.match(/\.wrong :is\(([^)]+)\) \{ display: none !important; \}/)?.[1].split(',')
for (const cue of ['[data-piece=coin]','[data-route=pay] .lit-rail','.still','.paid','[data-piece=token]']) {
  assert(suppressed?.includes(cue), 'Refusal must hide '+cue)
}
assert.match(css,/\[data-route=pay\] \.lit-rail \{ stroke: var\(--g\)/)
console.log(`PASS  ${duration} ms, five beats, two layouts, network endpoint, refusal, both label sets, shared stamp and Questions`)

// Run in a temporary local Firefox profile. The iframe renders the actual
// generated page and its CSP, fonts and script at each viewport size.
async function measureWidths() {
  for (const frame of document.querySelectorAll('iframe')) {
    const doc = frame.contentDocument
    const root = doc.documentElement
    const initial = [...doc.querySelectorAll('details')].map(item => [item,item.open])
    const docs = doc.querySelector('.docs')
    if (docs) {
      // Capture exactly what Copy would write without touching the system clipboard.
      const script = !frame.hasAttribute('sandbox')
      let copied
      Object.defineProperty(frame.contentWindow.navigator, 'clipboard', {
        value: { async writeText(text) { copied = text } }
      })
      for (const pre of docs.querySelectorAll('pre')) {
        const button = pre.previousElementSibling.querySelector('button')
        const code = pre.querySelector('code')
        if (!!button !== script || !code?.textContent.trim() || !code.getClientRects().length)
          throw Error(frame.src+' code block or copy button')
        if (!script) continue
        copied = null
        button.click()
        if (copied !== code.textContent) throw Error(frame.src+' copy changed the code')
      }
    }
    await doc.fonts.ready
    if (getComputedStyle(root).scrollbarWidth !== 'thin' || getComputedStyle(root).scrollbarColor === 'auto')
      throw Error('missing scrollbar theme')
    for (const width of [1920,1280,1024,768,390,320]) {
      frame.width = width
      frame.height = 640
      for (const gutter of [0,15]) {
        root.style.scrollbarWidth = gutter ? 'auto' : 'none'
        root.style.overflowY = 'scroll'
        frame.getBoundingClientRect()
        const context = frame.src+' '+width+'px gutter '+gutter
        if (root.clientWidth !== width-gutter) throw Error(context+' got '+root.clientWidth)
        const nav = [...doc.querySelectorAll('header > nav:first-of-type a')]
        const bounds = el => el.getBoundingClientRect()
        if (nav.length !== 3 || !nav.every(a => bounds(a).height === 44 && bounds(a).width >= 44 &&
          bounds(a).top === bounds(nav[0]).top)) throw Error(context+' site menu targets')
        if (!frame.src.endsWith('404.html') && doc.querySelectorAll('header [aria-current]').length !== 1)
          throw Error(context+' missing current page')
        const segments = [...doc.querySelectorAll('.viewers:not([hidden]) button')]
        if (segments.length && (segments.length !== 8 || !segments.every(el => bounds(el).height === 44)))
          throw Error(context+' viewer sizes')
        for (const el of doc.querySelectorAll('.button, .actions a, .viewers button, .code-bar button, summary, header nav a')) {
          if (!bounds(el).width) continue
          const style = getComputedStyle(el)
          const small = el.matches('.code-bar button')
          if (style.fontSize !== '15px' || style.fontWeight !== '600' || style.borderRadius !== '10px' ||
              style.paddingInlineStart !== (small ? '12px' : '16px') || bounds(el).height !== (small ? 36 : 44))
            throw Error(context+' control dimensions: '+el.textContent)
        }
        if (docs) {
          const wide = width >= 1024
          const visible = selector => !!docs.querySelector(selector).getClientRects().length
          if (visible('aside > nav') !== wide || visible('.menu summary') === wide || !visible('.doc-stage'))
            throw Error(context+' docs navigation or stage')
          if (!wide) {
            docs.querySelector('.menu').open = true
            if (!visible('.menu [aria-current]')) throw Error(context+' missing menu entry')
          }
          const field = docs.querySelector('#search')
          if (!!field === frame.hasAttribute('sandbox')) throw Error(context+' search field')
          if (field) {
            const search = text => {
              field.value = text
              field.dispatchEvent(new frame.contentWindow.Event('input'))
              return [...docs.querySelectorAll('.search li a')]
            }
            const found = search('DOCKER unlock')
            if (!found[0]?.getAttribute('href').endsWith('/402/docker/')) throw Error(context+' search order')
            if (found.some(link => link.getBoundingClientRect().height < 44)) throw Error(context+' search target')
            if (root.scrollWidth > root.clientWidth) throw Error(context+' search overflows')
            if (search('rator').length) throw Error(context+' search inside a word')
            if (!search('privacy').length) throw Error(context+' search for privacy')
            if (search('<b>zzz').length || !/Nothing found/.test(docs.querySelector('.search p').textContent)) throw Error(context+' empty search')
            if (search('').length || docs.querySelector('.searching')) throw Error(context+' cleared search')
          }
        }
        const caption = doc.querySelector('.readout')
        if (caption) {
          const lineHeight = parseFloat(getComputedStyle(caption).lineHeight)
          const initial = caption.textContent
          for (const row of doc.querySelectorAll('#steps li,.refusal b,.refusal span')) {
            caption.textContent = row.dataset.caption ?? row.textContent
            if (caption.getBoundingClientRect().height > lineHeight+1) throw Error(context+' caption wraps '+caption.textContent)
          }
          caption.textContent = initial
        }
        for (const el of doc.querySelectorAll('details')) el.open = true
        if (root.scrollWidth > root.clientWidth || getComputedStyle(doc.body).overflowX !== 'visible')
          throw Error(context+' page overflows '+root.scrollWidth)
        for (const el of doc.querySelectorAll('details')) el.open = false
        if (root.scrollWidth > root.clientWidth) throw Error(context+' closed page overflows')
      }
    }
    // Restore initial disclosure state before the product-specific checks.
    for (const [item,open] of initial) item.open = open
    root.style.scrollbarWidth = 'none'
    root.style.overflowY = ''
  }
}

async function measureHome() {
  for (const frame of [...document.querySelectorAll('iframe')].slice(0,2)) {
    const doc = frame.contentDocument
    const find = selector => doc.querySelector(selector)
    const all = selector => [...doc.querySelectorAll(selector)]
    const script = !frame.hasAttribute('sandbox')
    const check = (pass, message) => {
      if (!pass) throw Error(frame.width + 'px ' + message)
    }
    const rect = el => el.getBoundingClientRect()
    const controls = all('button[data-object]')
    check(controls.length === 6 && controls.every(b => b.hidden !== script),'object controls')
    check(find('.hint').hidden !== script && find('.transport').hidden !== script,'fallback controls')
    check(find('#steps').offsetHeight && !find('#steps').closest('[aria-hidden]'),'static steps')
    check(all('summary').length === 6,'questions')
    for (const summary of all('summary')) {
      const item = summary.parentElement
      const icon = () => getComputedStyle(summary,'::after').backgroundSize
      const closed = icon()
      check(!item.open && summary.tabIndex === 0 && rect(summary).height >= 44 &&
        rect(summary).width === rect(item).width && closed.includes('2px 14px'),'closed question')
      summary.focus()
      summary.click()
      check(doc.activeElement === summary && item.open && rect(item.querySelector('p')).height &&
        icon() !== closed,'open question')
      summary.click()
    }
    // Original Firefox heights with scripting on and off, before Questions.
    for (const [width,height,enhanced,plain] of [[1920,1080,2884,3383],[1440,900,2799,3298],[1366,650],[1280,720,2605,3104],
      [1024,768,2441,2864],[768,1024,2373,2907],[390,844,3516,4666],[320,640,3337,4487]]) {
      const max = script ? enhanced : plain
      frame.width = width
      frame.height = height
      frame.getBoundingClientRect()
      doc.defaultView.scrollTo(0,0)
      const stage = rect(find('.stage'))
      check(stage.top < height && stage.height > 0,'drawing below fold')
      if (width >= 1280 && height >= 720) {
        check(rect(find('.readout')).bottom <= height && (!script || rect(find('.hint')).bottom <= height),'caption below fold')
      }
      if (max) check(doc.documentElement.scrollHeight <= max,'longer than original '+doc.documentElement.scrollHeight)
      const links = all('.headline a')
      check(links.length === 2 && links.every(a => rect(a).height === 44 && rect(a).width === rect(links[0]).width),'actions')
      const [main,second] = links.map(a => getComputedStyle(a))
      check(main.backgroundColor === 'rgb(244, 183, 40)' && second.borderTopColor === main.backgroundColor &&
        second.backgroundColor === 'rgba(0, 0, 0, 0)', 'action colors')
      if (script) check(rect(find('.transport')).right <= rect(find('#purchase')).right + 1, 'pause outside content')
      const svg = find(width < 768 ? '.phone' : '.wide')
      const bounds = rect(svg)
      if (!script) {
        check(!find('.ready') && rect(find('.legend')).height > 1 && rect(svg.querySelector('.still')).width &&
          rect(svg.querySelector('.paid')).width && !find('button:not([hidden])'),'missing complete fallback')
      }
      for (const gold of all('.gold')) {
        const style = getComputedStyle(gold)
        check(style[gold.localName === 'tspan' ? 'fill' : 'color'] === 'rgb(244, 183, 40)', 'incorrect gold')
      }
      for (const button of controls) {
        const key = button.dataset.object
        const label = svg.querySelector('.label-'+key)
        const node = svg.querySelector('[data-node='+key+']')
        const center = node.getScreenCTM()
        const target = rect(button)
        if (script) check(target.width >= 44 && target.height >= 44 &&
          Math.abs(target.x+target.width/2-center.e)<1 && Math.abs(target.y+target.height/2-center.f)<1,'target off '+key)
        for (const mode of ['plain','technical']) {
          const group = label.querySelector('.'+mode)
          const texts = [...group.querySelectorAll('text')]
          const term = texts.map(t => t.textContent).join(' ')
          check(button.textContent.includes(term) && find('.legend').textContent.includes(term),'inaccessible '+term)
          if (mode === 'technical') {
            check(!rect(group).width,'technology visible initially')
            if (!script) continue
            label.classList.add('reveal')
          }
          for (const text of texts) {
            const r = rect(text)
            check(r.width && r.left >= bounds.left && r.right <= bounds.right && r.top >= bounds.top && r.bottom <= bounds.bottom,'clipped '+term)
            if (width === 1280 || width === 390) check(parseFloat(getComputedStyle(text).fontSize)*text.getScreenCTM().a >= 13,'small '+term)
          }
          if (mode === 'technical') {
            check(rect(find('.stage')).height === stage.height,'reveal shifted drawing '+key)
            label.classList.remove('reveal')
          }
        }
      }
    }
  }
}

// Inspect the painted coordinates, independently of the generator's route data.
async function measureAgent() {
  const frames = document.querySelectorAll('.agent-frame')
  if (frames.length !== 2) throw Error('missing agent frames')
  for (const frame of frames) {
    const doc = frame.contentDocument
    const all = selector => [...doc.querySelectorAll(selector)]
    const rect = el => el.getBoundingClientRect()
    const check = (pass, message) => {
      if (!pass) throw Error('/402 '+frame.width+'px '+message)
    }
    const near = (a,b) => Math.abs(a-b) < 1
    await doc.fonts.ready
    for (const width of [1280,1024,768,390,320]) {
      frame.width = width
      rect(frame)
      check(doc.documentElement.scrollWidth <= width, 'page overflows')
      const desktop = doc.querySelector('#desktop')
      if (width === 390) {
        const previewHeight = desktop?.offsetHeight ?? 0
        check(previewHeight < 1200 && doc.body.scrollHeight - previewHeight < 5000,'phone page too tall')
      }
      if (desktop) {
        const image = desktop.querySelector('img')
        // The iframe is offscreen. Load the selected source after each resize.
        image.loading = 'eager'
        await new Promise(requestAnimationFrame)
        await image.decode()
        const box = rect(image)
        const [w,h] = width < 768 ? [840,1520] : [2560,1600]
        check(image.naturalWidth === w && image.naturalHeight === h, 'wrong preview source')
        check(box.width >= Math.min(400, width * .85) && near(box.height, box.width*h/w + 1), 'preview size')
      }
      const menu = doc.querySelector('.menu')
      menu.open = true
      check(doc.documentElement.scrollWidth <= width, 'open menu overflows')
      if (width < 768) check(rect(menu).height && !rect(doc.querySelector('header > nav + nav')).height, 'missing compact menu')
      for (const control of all('a,summary')) {
        const box = rect(control)
        if (box.width) check(box.width >= 44 && box.height >= 44, 'small target '+control.textContent)
      }
      menu.open = false
      const boxes = []
      function label(el, box, name) {
        const size = parseFloat(getComputedStyle(el).fontSize)*(el.getScreenCTM?.().a ?? 1)
        check(size >= 13 && box.width && box.height, 'missing or small label '+name)
        for (const other of boxes) {
          const dx = Math.min(box.right,other.box.right)-Math.max(box.left,other.box.left)
          const dy = Math.min(box.bottom,other.box.bottom)-Math.max(box.top,other.box.top)
          check(dx <= 1 || dy <= 1, 'overlapping drawing text: '+name+' / '+other.name)
        }
        boxes.push({box,name})
      }
      const drawings = all('.floor svg')
      check(drawings.length === 3, 'purchase drawings')
      for (const svg of drawings) {
        const bounds = rect(svg)
        check(bounds.height >= 160, 'short drawing')
        for (const text of svg.querySelectorAll('text')) {
          const r = rect(text)
          label(text,r,text.textContent)
          check(r.left >= bounds.left && r.right <= bounds.right && r.top >= bounds.top && r.bottom <= bounds.bottom, 'clipped '+text.textContent)
        }
      }
      // Ranges give each wrapped line its own box, including the HTML labels
      // set around the wall. Measure text nodes so nested name spans count once.
      for (const root of all('.sequence, #accounts')) {
        const walker = doc.createTreeWalker(root,NodeFilter.SHOW_TEXT)
        while (walker.nextNode()) {
          const node = walker.currentNode
          if (!node.data.trim() || node.parentElement.closest('svg')) continue
          const range = doc.createRange()
          range.selectNodeContents(node)
          const lines = [...range.getClientRects()].filter(r => r.width)
          check(lines.length,'hidden text '+node.data)
          for (const line of lines) label(node.parentElement,line,node.data)
        }
      }
      const vertical = width < 704
      const wall = rect(doc.querySelector('.wall'))
      const blocks = all('.block')
      check(blocks.length === 4 && (vertical || wall.height > 0),'wall or stops missing')
      for (const block of blocks) {
        const beam = rect(block.querySelector('.beam'))
        const stop = rect(block.querySelector('.stop-mark'))
        const edge = vertical ? rect(block).top + parseFloat(getComputedStyle(block,'::before').top) : wall.left
        const end = vertical ? beam.bottom : beam.right
        check(near(end,edge), 'blocked line crosses or misses wall')
        check(near((stop.left+stop.right)/2,vertical ? beam.left+beam.width/2 : end) &&
          near((stop.top+stop.bottom)/2,vertical ? end : beam.top+beam.height/2), 'stop off line')
      }
      const pass = rect(doc.querySelector('.pass .beam'))
      const coin = rect(doc.querySelector('.allowance svg'))
      check(pass.right >= coin.left && pass.right <= coin.right && pass.bottom >= coin.top && pass.bottom <= coin.bottom, 'allowance misses payment')
      checkRails(doc.querySelector('.sequence'),[['request','buyer','wallet'],['ask','wallet','store'],['answer','store','wallet'],
        ['pay','wallet','network'],['page','store','wallet'],['return','wallet','buyer']],check)
    }
  }
}

// Validate the transformed endpoints against the rendered objects. Route
// metadata alone cannot catch a changed point or an offset stroke.
function checkRails(root, routes, check) {
  const near = (a,b) => Math.abs(a-b) < 1
  check(root.querySelectorAll('[data-route]').length === routes.length, 'unexpected rail')
  for (const [id,from,to,rest] of routes) {
    const route = root.querySelector('[data-route="'+id+'"]')
    check(route && route.dataset.from === from && route.dataset.to === to, id+' wrong destination')
    const svg = route.ownerSVGElement
    const anchor = key => svg.querySelector('[data-node="'+key+'"]').getScreenCTM()
    const lit = route.querySelector('.lit-rail')
    check((getComputedStyle(lit).stroke === 'rgb(244, 183, 40)') === (id === 'pay'),id+' wrong gold rail')
    if (id === 'pay') check(svg.querySelector('[data-node=network] use[href="#vault"]'), 'network vault missing')
    const lines = route.querySelectorAll('polyline')
    check(lines.length === 3,id+' missing rail')
    for (const line of lines) {
      const start = line.getPointAtLength(0).matrixTransform(line.getScreenCTM())
      const end = line.getPointAtLength(line.getTotalLength()).matrixTransform(line.getScreenCTM())
      check(near(start.x,anchor(from).e) && near(start.y,anchor(from).f),id+' misses '+from)
      check(near(end.x,anchor(to).e) && near(end.y,anchor(to).f),id+' misses '+to)
    }
    if (rest) {
      const piece = svg.querySelector('[data-rest="'+rest+'"]')
      check(piece && getComputedStyle(piece).display !== 'none','missing '+rest)
      for (const mark of [piece,...svg.querySelectorAll('[data-confirm]')]) {
        const point = mark.getScreenCTM()
        const rail = route.querySelector('.rail')
        const local = new DOMPoint(point.e,point.f).matrixTransform(rail.getScreenCTM().inverse())
        check(rail.isPointInStroke(local),rest+' or mark off rail')
      }
    }
  }
}

async function measurePay() {
  const frames = document.querySelectorAll('.pay-frame')
  if (frames.length !== 2) throw Error('missing shop frames')
  for (const frame of frames) {
    const doc = frame.contentDocument
    const find = selector => doc.querySelector(selector)
    const all = selector => [...doc.querySelectorAll(selector)]
    const rect = element => element.getBoundingClientRect()
    const script = !frame.hasAttribute('sandbox')
    const check = (pass, message) => {
      if (!pass) throw Error('/pay '+frame.width+'px '+(script ? '' : 'no script ')+message)
    }
    const button = find('#sale .transport')
    const details = all('.disclosures details')
    const picker = all('#privacy button')
    await doc.fonts.ready
    check(button.hidden !== script && picker.length === (script ? 8 : 1),'controls')
    check(details.every((row,i) => row.open === (!script || i === 0)),'initial disclosures')
    for (const width of [1280,1024,768,390,320]) {
      const phone = width < 768
      frame.width = width
      rect(frame)
      const menu = find('.menu')
      menu.open = true
      check(doc.documentElement.scrollWidth <= width, 'open menu overflows')
      for (const control of all('a,button,summary')) {
        const r = rect(control)
        if (r.width) check(r.width >= 44 && r.height >= 44,'small target '+control.textContent)
      }
      menu.open = false
      const height = doc.body.scrollHeight
      if (width === 1280) check(height < 4300,'desktop page too tall')
      if (phone) check(height < 5200,'phone page too tall')
      check(!!rect(find('#privacy table')).width !== phone && !!rect(details[0]).width === phone,'visibility layout')
      if (phone) for (const row of details) row.open = true
      check(doc.documentElement.scrollWidth <= width,'page overflows')
      const boxes = []
      function record(box, text, group) {
        check(box.left >= -1 && box.right <= width+1,'text overflows '+text)
        for (const other of boxes) {
          if (group && group === other.group) continue
          const dx = Math.min(box.right,other.box.right)-Math.max(box.left,other.box.left)
          const dy = Math.min(box.bottom,other.box.bottom)-Math.max(box.top,other.box.top)
          check(dx <= 1 || dy <= 1,'overlapping text: '+text+' / '+other.text)
        }
        boxes.push({box,text,group})
      }
      // Each line of HTML has its own range, including wrapped addresses
      // and all seven expanded disclosures on phones.
      const walker = doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode
        if (!node.data.trim() || node.parentElement.closest('svg,.sr,.skip,script,details:not([open]) nav')) continue
        const range = doc.createRange()
        range.selectNodeContents(node)
        // A font's ascenders and descenders can extend beyond its line box.
        const height = parseFloat(getComputedStyle(node.parentElement).lineHeight)
        for (const line of range.getClientRects()) {
          if (!line.width) continue
          const inset = Math.max(0,(line.height-height)/2) || 0
          record(new DOMRect(line.x,line.y+inset,line.width,line.height-2*inset),node.data)
        }
      }
      for (const fact of all(phone ? 'dd span' : 'td span')) {
        const marker = getComputedStyle(fact,'::before')
        check(rect(fact).width && parseFloat(marker.width) > 0 && marker.content !== 'none','missing visibility marker')
      }
      const layout = phone ? '.phone' : '.wide'
      const stage = find('#sale .stage '+layout)
      const payout = find('.payout '+layout)
      const invoice = find('.invoice svg')
      for (const svg of [invoice,stage,payout]) {
        const bounds = rect(svg)
        check(bounds.width > 0 && bounds.left >= -1 && bounds.right <= width+1,'drawing overflows')
        const local = []
        for (const label of svg.querySelectorAll('text')) {
          const {a,b} = label.getScreenCTM()
          const size = parseFloat(getComputedStyle(label).fontSize)*Math.hypot(a,b)
          const box = rect(label)
          check(size >= 13 && box.width,'missing or small label '+label.textContent)
          check(box.left >= bounds.left && box.right <= bounds.right && box.top >= bounds.top && box.bottom <= bounds.bottom,'clipped '+label.textContent)
          // The skewed receipt's screen rectangles intersect even when
          // the lettering doesn't. Compare its type before projection.
          if (svg === invoice) {
            const paper = invoice.querySelector('text').parentElement.getScreenCTM()
            const transform = paper.inverse().multiply(label.getScreenCTM())
            const {x,y,width,height} = label.getBBox()
            const start = new DOMPoint(x,y).matrixTransform(transform)
            const end = new DOMPoint(x+width,y+height).matrixTransform(transform)
            const b = new DOMRect(start.x,start.y,end.x-start.x,end.y-start.y)
            for (const a of local) check(b.x >= a.x+a.width-1 || a.x >= b.x+b.width-1 ||
              b.y >= a.y+a.height-1 || a.y >= b.y+b.height-1,'overlapping invoice text '+label.textContent)
            local.push(b)
          }
          record(box,label.textContent,svg === invoice ? svg : null)
        }
      }
      for (const label of [invoice.querySelector('text:last-child'),stage.querySelector('.gold')])
        check(getComputedStyle(label).fill === 'rgb(244, 183, 40)','missing gold')
      for (const label of [invoice.querySelector('text:nth-last-child(2)'),payout.querySelector('.amount')])
        check(getComputedStyle(label).fill !== 'rgb(244, 183, 40)','gold dollar or token')
      checkRails(stage,[['invoice','store','buyer','invoice'],['pay','buyer','network','coin'],
        ['find','network','checkout','read'],['allow','checkout','store','permission'],['page','store','buyer','page']],check)
      checkRails(payout,[['settle','checkout','bank','token']],check)
      const captions = svg => [...svg.querySelectorAll('.captions text')].map(t => t.textContent).join(' ')
      check(captions(stage).includes('Buyer pays ZEC, DeegaLabs holds it'),'missing handoff')
      for (const label of ['3 Zcash confirmations','2.00 tUSDT','demo token, no value','Shop’s account','BSC testnet'])
        check(captions(payout).includes(label),'missing '+label)
      check(find('.payout .status').checkVisibility({opacityProperty:true,visibilityProperty:true}),'hidden demo status')
      const times = [...payout.querySelectorAll('[data-confirm]')].map(m => +m.dataset.confirm)
      check(times.length === 3 && times.every((t,i) => t > (times[i-1] || 0)),'confirmation sequence')
      // Compare the caption centres to the objects in floor coordinates,
      // independent of the viewport scale. Allow room for the outer edges.
      function aligned(label, object, tolerance = 12) {
        const box = rect(label)
        const anchor = object.getScreenCTM()
        const unit = label.getScreenCTM().a
        check(Math.abs(box.left+box.width/2-anchor.e) <= tolerance*unit &&
          Math.abs(box.top+box.height/2-anchor.f) < 145*unit,'misplaced '+label.textContent)
      }
      const actors = ['buyer','store','network','checkout']
      const labels = stage.querySelectorAll('.captions text')
      actors.forEach((key,i) => aligned(labels[i],stage.querySelector('[data-node="'+key+'"]')))
      const bank = payout.querySelector('[data-node=bank]')
      for (const label of payout.querySelectorAll('.captions text')) {
        if (/account|BSC testnet/.test(label.textContent)) {
          aligned(label,bank)
          check(rect(label).top > bank.getScreenCTM().f,'account label misplaced')
        } else if (label.textContent === 'DeegaLabs') aligned(label,payout.querySelector('[data-node=checkout]'))
        else if (/Zcash|confirmations/.test(label.textContent)) aligned(label,payout.querySelectorAll('[data-confirm]')[1],26)
        else aligned(label,payout.querySelector('[data-rest=token]'),26)
      }
      if (script) {
        const rows = all('#privacy tbody tr')
        for (const item of picker.slice(1).concat(picker[0])) {
          item.click()
          const live = find('#privacy [aria-live]').textContent
          check(item.ariaPressed === 'true' && picker.filter(b => b.ariaPressed === 'true').length === 1,'viewer selection')
          const index = picker.indexOf(item) - 1
          check(index < 0 ? live === 'Showing all viewers.' && !find('#privacy tr.selected') :
            rows[index].classList.contains('selected') && [...rows[index].cells].every(c => live.includes(c.textContent)), 'viewer announcement')
          if (phone) check(details.every((d,i) => d.hidden === (index >= 0 && i !== index) &&
            d.open === (index < 0 ? i === 0 : i === index)), 'viewer disclosures')
        }
      }
      if (phone && script) details.forEach((row,i) => row.open = i === 0)
    }
  }
}

async function measureLoops() {
  const wait = ms => new Promise(resolve => setTimeout(resolve,ms))
  for (const id of ['purchase','flow','isolation','sale']) {
    const frame = document.querySelector(id === 'purchase' ? 'iframe' : id === 'sale' ? '.pay-frame' : '.agent-frame')
    const doc = frame.contentDocument
    const root = doc.getElementById(id)
    const button = root.querySelector('.transport')
    const check = (pass,msg) => { if (!pass) throw Error(id+' '+msg) }
    frame.width = 1024
    frame.height = 650
    frame.scrollIntoView()
    root.scrollIntoView()
    const clock = () => root.getAnimations().find(a => a.effect.target === root)
    const animations = () => root.getAnimations({subtree:true})
    const duration = () => clock().effect.getTiming().duration
    async function until(predicate, msg) {
      for (let i = 0; i < 100; i++) {
        if (predicate()) return
        await wait(20)
      }
      check(false,msg)
    }
    await until(() => clock()?.playState === 'running','no autostart')
    const finish = async () => {
      const active = clock()
      animations().forEach(a => a.finish())
      await until(() => clock() && clock() !== active,'clock stalled')
    }
    const rect = button.getBoundingClientRect()
    check(rect.width === 44 && rect.height === 44 && button.ariaLabel === 'Pause','pause target')
    button.focus({focusVisible:true})
    check(doc.activeElement === button && getComputedStyle(button).outlineWidth === '2px' &&
      parseFloat(getComputedStyle(button).outlineOffset) > 0, 'transport focus')
    button.click()
    check(button.ariaLabel === 'Play' && animations().every(a => a.playState !== 'running') &&
      getComputedStyle(button.querySelector('.resume')).display !== 'none','pause')
    button.click()
    check(button.ariaLabel === 'Pause' && clock().playState === 'running','resume')
    const tab = window.open('about:blank','_blank')
    try {
      await until(() => doc.hidden && clock().playState === 'paused','hidden tab')
    } finally {
      tab.close()
    }
    await until(() => !doc.hidden && clock().playState === 'running','visible tab')
    doc.defaultView.scrollTo(0,doc.body.scrollHeight)
    await until(() => clock().playState === 'paused','offscreen')
    root.scrollIntoView()
    await until(() => clock().playState === 'running','return onscreen')
    if (id === 'purchase') {
      const objects = [...root.querySelectorAll('[data-object]')]
      const pointer = (target,type,pointerType='mouse') => target.dispatchEvent(new PointerEvent(type,{pointerType}))
      const first = objects[0]
      for (const target of objects) {
        const key = target.dataset.object
        const node = root.querySelector('.wide [data-node='+key+']')
        const label = root.querySelector('.wide .label-'+key)
        const tech = label.querySelector('.technical')
        const name = target.textContent
        const initial = tech.textContent
        const y = node.querySelector('g').getBoundingClientRect().y
        pointer(target,'pointerenter')
        check(tech.textContent !== initial && tech.querySelector('text[x]') && target.textContent === name,'decipher '+key)
        const line = tech.querySelector('text')
        const start = line.getStartPositionOfChar(0).x
        await wait(165)
        check(tech.textContent.startsWith(initial.slice(0,2)) && tech.textContent !== initial &&
          line.getStartPositionOfChar(0).x === start,'left-to-right reveal '+key)
        await wait(305)
        check(tech.textContent === initial && tech.getBoundingClientRect().width &&
          node.querySelector('g').getBoundingClientRect().y < y && node.querySelector('.glow').getBoundingClientRect().width,'settle or lift '+key)
        pointer(target,'pointerleave')
        check(!tech.getBoundingClientRect().width && label.querySelector('.plain text[x]'),'leave '+key)
        pointer(target,'pointerenter','touch')
        target.click()
        pointer(target,'pointerleave','touch')
        check(target.ariaPressed === 'true' && tech.getBoundingClientRect().width && clock().playState === 'running','pin '+key)
      }
      check(objects.filter(b => b.ariaPressed === 'true').length === 1,'multiple pins')
      objects.at(-1).click()
      check(!root.querySelector('[data-node].reveal'),'second tap')
      first.click()
      doc.body.click()
      check(!root.querySelector('[data-node].reveal'),'outside click')
      first.focus({focusVisible:true})
      check(root.querySelector('[data-node].reveal'),'focus')
      first.click()
      doc.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))
      check(!root.querySelector('[data-node].reveal'),'Escape')
      const caption = () => root.querySelector('.readout').textContent
      const rows = [...root.querySelectorAll('#steps li')]
      // Seek using the real Web Animations finish event, including the rest.
      for (let i = 0; i < rows.length && !root.classList.contains('complete'); i++) await finish()
      check(root.classList.contains('complete') && caption() === 'Page received.' && duration() === 2500,'complete rest')
      await finish()
      for (const row of rows) {
        check(root.classList.contains('wrong') && duration() === +row.dataset.ms &&
          !animations().some(a => a.effect.target.dataset.piece === 'coin') &&
          !root.querySelector('.wide .still').getBoundingClientRect().width,'refusal payment')
        if (row.dataset.cargo === 'checks') break
        check(caption() === 'What if the address is wrong?','wrong address question')
        await finish()
      }
      await finish()
      check(caption() === 'Stops here. Nothing leaves the wallet.' && duration() === 2500 &&
        root.querySelector('.wide .rule:nth-of-type(2) .deny').getBoundingClientRect().width,'refusal stop')
      await finish()
      for (const row of rows) {
        check(!root.classList.contains('wrong') && duration() === +row.dataset.ms && caption() === row.dataset.caption,'normal step '+row.dataset.cargo)
        if (row.dataset.cargo === 'coin') check(animations().some(a => a.effect.target.dataset.piece === 'coin'),'missing payment')
        await finish()
      }
    } else {
      if (duration() === 2500) await finish()
      const length = duration()
      check(length > 3000 && length < 6000,'scene duration')
      if (id === 'flow') {
        check(animations().some(a => a.effect.target.dataset.piece === 'coin'),'no moving coin')
      }
      if (id === 'sale') {
        const paid = root.querySelector('.wide .paid')
        const receipt = root.querySelector('.wide [data-node=checkout] use[href="#receipt"]')
        check(getComputedStyle(receipt).getPropertyValue('--g').trim() === '#f4b728','gold receipt')
        const stamp = animations().find(a => a.effect.target === paid)
        check(stamp?.effect.getTiming().delay === 2170,'stamp timing')
        stamp.currentTime = 2000
        check(getComputedStyle(paid).opacity === '0','early stamp')
        stamp.finish()
        check(getComputedStyle(paid).opacity === '1','missing stamp')
      }
      await finish()
      check(duration() === 2500 && animations().length === 1,'rest')
      await finish()
      check(duration() === length && animations().length > 1,'restart')
    }
  }
}

async function measureReduced() {
  for (const frame of document.querySelectorAll('iframe:not([sandbox])')) {
    const doc = frame.contentDocument
    if (!doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches) throw Error('reduced motion preference')
    for (const control of doc.querySelectorAll('.transport')) {
      if (!control.hidden) throw Error('dead control in reduced motion')
    }
    const button = doc.querySelector('[data-object]')
    if (!button) continue
    const text = doc.querySelector('.phone .technical')
    const original = text.textContent
    button.click()
    if (!text.getBoundingClientRect().width || text.textContent !== original || text.querySelector('text[x]') ||
      doc.getAnimations().length || !doc.querySelector('.complete')) throw Error('reduced motion reveal')
  }
}

function checkLayout(reduced) {
  const cache = join(homedir(), '.cache/ms-playwright')
  const firefox = process.env.FIREFOX_BIN || (existsSync(cache) && readdirSync(cache)
    .filter(dir => /^firefox-\d+$/.test(dir)).map(dir => join(cache,dir,'firefox/firefox')).find(existsSync)) || 'firefox'
  const temp = mkdtempSync(join(tmpdir(), 'site-check-'))
  try {
    const profile = join(temp, 'profile')
    mkdirSync(profile)
    writeFileSync(join(profile,'user.js'), [
      'user_pref("browser.dom.window.dump.enabled", true);',
      `user_pref("ui.prefersReducedMotion", ${Number(reduced)});`,
      'user_pref("dom.disable_open_during_load", false);',
      'user_pref("browser.link.open_newwindow", 3);',
      'user_pref("browser.tabs.loadDivertedInBackground", false);',
      'user_pref("widget.non-native-theme.scrollbar.size.override", 15);',
      'user_pref("widget.non-native-theme.scrollbar.style", 4);',
      'user_pref("widget.gtk.overlay-scrollbars.enabled", false);',
      'user_pref("ui.useOverlayScrollbars", 0);',
      'user_pref("dom.allow_scripts_to_close_windows", true);',
      'user_pref("browser.startup.homepage_override.mstone", "ignore");',
      'user_pref("datareporting.policy.dataSubmissionEnabled", false);'
    ].join('\n'))
    cpSync(dist, join(temp,'site'), { recursive:true })
    const file = join(temp,'site','measure.html')
    writeFileSync(file, `<!doctype html><iframe src="index.html"></iframe>
      <iframe sandbox="allow-same-origin" src="index.html"></iframe>
      <iframe class="agent-frame" src="402/index.html"></iframe>
      <iframe class="agent-frame" sandbox="allow-same-origin" src="402/index.html"></iframe>
      <iframe class="pay-frame" src="pay/index.html"></iframe>
      <iframe class="pay-frame" sandbox="allow-same-origin" src="pay/index.html"></iframe>
      ${docsPages.map(page => `<iframe src="${page}"></iframe>
        <iframe sandbox="allow-same-origin" src="${page}"></iframe>`).join('\n')}
      <iframe src="404.html"></iframe>
      <script>${checkRails}
      ${measureWidths}
      ${measureLoops}
      ${measureReduced}
      const normal = () => measureWidths().then(${measureHome}).then(${measureAgent}).then(${measurePay}).then(measureLoops)
      onload = () => (${reduced ? 'measureReduced' : 'normal'})().then(() => dump('LAYOUT OK\\n'),
        e => dump('LAYOUT FAIL ' + e.message + '\\n')).finally(() => window.close())</script>`)
    const log = join(temp, 'browser.log')
    const fd = openSync(log, 'w')
    try {
      const result = spawnSync(firefox,['-headless','-no-remote','-profile',profile,pathToFileURL(file).href],
        { stdio:['ignore',fd,fd], timeout:40000 })
      if (result.error) throw result.error
    } finally {
      closeSync(fd)
    }
    const output = readFileSync(log, 'utf8')
    assert(output.includes('LAYOUT OK'),output.match(/LAYOUT FAIL .*/)?.[0] || output.slice(-1200))
  } finally {
    rmSync(temp, { recursive:true, force:true })
  }
}
checkLayout(true)
checkLayout(false)
if (config.features.docs) console.log('PASS  Firefox docs navigation, stage, code and copy with and without script')
console.log('PASS  Firefox /pay rails, text, targets, visibility, controls and overflow with and without script at 1280, 1024, 768, 390 and 320')
console.log('PASS  Firefox /402 routes, wall, text, targets and overflow with and without script at 1280, 1024, 768, 390 and 320')
console.log('PASS  Firefox all pages with 0 and 15 px scrollbars, home fit, labels, Questions, reduced motion, all loops and refusal')

// Command names, paths and SDK imports are protocol literals, independent of branding.
const literals = html => html.match(/<code>[^]*?<\/code>/g) ?? []
const examples = new Map(docsPages.map(page => [page, literals(read(page))]))
const renamed = { ...config, family: 'Linden', networkStage:'Testnet and mainnet', payoutNetwork:'Other chain', noindex: false, baseUrl:'https://linden.example', xHandle:null, repositories:{ organization:null, agent:null, desktop:null, shop:null }, checkoutUrl:'https://example.invalid/checkout' }
const nextNames = names(renamed)
try {
  build(renamed)
  assert(read('pay/index.html').includes('href="'+renamed.checkoutUrl+'">See the demo checkout</a>'))
  const originals = Object.values(names(config))
  const generated = files()
  for (const file of generated) {
    let source = read(file)
    if (examples.has(file)) {
      assert.deepEqual(literals(source), examples.get(file), 'Changed code in '+file)
      source = source.replace(/<code>[^]*?<\/code>/g, '')
    }
    if (file === searchScript) {
      const commands = [...examples.values()].flat().map(code => JSON.stringify(readable(code)).slice(1, -1))
      for (const code of commands.sort((a, b) => b.length - a.length)) source = source.replaceAll(code, '')
    }
    const data = (file + '\n' + source).toLowerCase()
    for (const old of originals) assert(!data.includes(old.toLowerCase()), 'Previous name in '+file)
  }
  for (const [page, name] of [['index.html',renamed.family],['402/index.html',nextNames.agent],['pay/index.html',nextNames.shop]]) {
    const html = read(page)
    assert(html.includes('<title>'+name))
    assert(html.split('<body')[1].replace(/<[^>]*>/g,'').includes(name))
  }
  for (const page of pages) {
    checkNames(read(page), renamed)
    const footer = read(page).split('<footer>')[1].replace(/<[^>]*>/g,'')
    for (const name of Object.values(nextNames)) assert(footer.includes(name))
  }
  const renamedHome = read('index.html')
  assert(!renamedHome.includes('x.com/'))
  for (const page of pages) {
    const text = read(page)
    assert(text.includes(renamed.networkStage+'.'))
    assert.doesNotMatch(text, /Testnet only|BNB Chain testnet/)
  }
  assert.equal(renamedHome.split(renamed.payoutNetwork).length-1,5)
  assert.equal(renamedHome.split(renamed.networkStage).length-1,3)
  assert.equal(read('pay/index.html').split(renamed.networkStage).length-1,3)
  for (const name of [nextNames.agent,nextNames.shop]) {
    const scene = renamedHome.replace(/<\/?tspan[^>]*>/g,'')
    assert.equal(scene.split('class="object-name">'+name+'</text>').length,3)
    assert(renamedHome.replace(/<[^>]*>/g,'').includes('See '+name))
  }
  for (const page of pages) assert(!read(page).includes(robotTag))
  const listed = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])
  assert.deepEqual(listed.sort(), pages.filter(page => page !== '404.html')
    .map(page => renamed.baseUrl+'/'+page.replace(/index\.html$/,'')).sort())
  for (const page of pages.filter(page => page !== '404.html')) {
    assert(read(page).includes(`<link rel="canonical" href="${renamed.baseUrl}/${page.replace(/index\.html$/,'')}">`), page)
  }
  assert.match(read('robots.txt'), /Sitemap: https:\/\/linden\.example\/sitemap\.xml/)
  assert.throws(() => build({ ...config, noindex:false, baseUrl:'' }), /HTTPS base address/)
  console.log(`PASS  Rename across all ${generated.length} output files and noindex switch`)
} finally {
  build()
}
