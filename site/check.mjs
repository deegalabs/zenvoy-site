import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, posix } from 'node:path'
import { build, config, dist, names } from './build.mjs'

const files = () => readdirSync(dist, { recursive: true })
  .filter(path => statSync(join(dist, path)).isFile())
const read = path => readFileSync(join(dist, path), 'utf8')
const banned = /quantum[\s-]*(?:safe|resistant)|post[\s-]*quantum/i
const explorer = /^https:\/\/testnet\.bscscan\.com\/address\/0x[\da-f]{40}$/i
const robotTag = '<meta name="robots" content="noindex">'
const explorers = new Set()
let links = 0

build()
const output = files()
const pages = output.filter(path => path.endsWith('.html'))
assert.deepEqual(pages.sort(), ['402/index.html','404.html','docs/index.html','index.html','pay/index.html'])
const script = 'assets/motion.js'
assert.deepEqual(output.filter(path => /\.[cm]?js$/i.test(path)), [script])
const motion = read(script)
assert.doesNotMatch(motion, /innerHTML|outerHTML|insertAdjacentHTML|document\s*\.\s*write|DOMParser|fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|(?:import|Function)\s*\(|eval|localStorage|sessionStorage|indexedDB|cookie|location|URLSearchParams|\.\s*style\b/i)
for (const name of Object.values(names(config))) assert(!motion.includes(name))
const ids = new Map()
for (const page of pages) {
  const html = read(page)
  const list = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1])
  assert.equal(list.length, new Set(list).size, 'Duplicate ID in ' + page)
  ids.set(page, new Set(list))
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
  assert.match(html, /http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; connect-src 'none'; script-src 'self'"/)
  const src = (page.includes('/') ? '../' : '') + script
  assert.deepEqual(html.match(/<script\b[^>]*>[^]*?<\/script>/gi), [`<script defer src="${src}"></script>`])
  assert.equal(html.match(/<script\b/gi).length, 1)
  assert.doesNotMatch(html, /product\s+default|receive\s+ZEC|\bdaily limit\b|\breport\b|invoice code|\bsecure\b/i)
  const footer = html.split('<footer>')[1]
  for (const path of ['/#together', '/pay/#privacy']) assert(footer.includes(path + '"'))
  assert.doesNotMatch(html, /<(?:base|style|form|iframe|object|embed|audio|video|image)\b|\s(?:on\w+|style|srcset|ping|action|poster|background)\s*=|http-equiv="refresh"|\.dc\.html|{{/i)
}

// Only navigations to the two explorers and an explicitly configured checkout
// may leave the site. Nothing in this test opens a connection.
function local(from, url) {
  assert(url && url !== '#' && !/^(?:[\w+.-]+:|\/\/)|[\\\s]/.test(url), from+' '+url)
  const [path, fragment] = url.split('#')
  let target = path ? posix.resolve('/', posix.dirname(from), path).slice(1) : from
  if (path.endsWith('/')) target = posix.join(target, 'index.html')
  assert(output.includes(target), 'Missing file from '+from+' to '+url)
  if (fragment) assert(ids.get(target)?.has(fragment), 'Missing ID from '+from+' to '+url)
}
for (const path of output.filter(file => /\.(css|html)$/.test(file))) {
  const source = read(path)
  assert.doesNotMatch(source, banned)
  assert.doesNotMatch(source, /@import|image-set\(|\.dc\.html/i)
  for (const [, url] of source.matchAll(/url\(\s*['"]?([^'")\s]+)['"]?\s*\)/gi)) local(path, url)
  for (const [, tag, attr, url] of source.matchAll(/<(\w+)\b[^>]*?\s(href|src)=["']([^"']*)["']/gi)) {
    if (tag === 'a' && attr === 'href') {
      links++
      if (path === 'pay/index.html' && explorer.test(url)) {
        explorers.add(url)
        assert(source.includes('<code>'+url.split('/').at(-1)+'</code>'))
        continue
      }
      if (path === 'pay/index.html' && url === config.checkoutUrl) continue
      if (config.baseUrl && url.startsWith(config.baseUrl+'/')) {
        local(path, url.slice(config.baseUrl.length))
        continue
      }
    }
    local(path, url)
  }
}
assert.equal(explorers.size, 2)
assert.equal(read('pay/index.html').includes('See the demo checkout'), config.checkoutUrl !== null)
console.log(`PASS  ${pages.length} pages, ${links} links, IDs, anchors, headings, local resources, CSP and indexing`)
for (const [page, stage] of [['index.html', /Pre-alpha[^]*In development/], ['402/index.html',/Pre-alpha/], ['pay/index.html',/In development/]]) {
  const html = read(page)
  for (const phrase of [stage,/Testnet only/,/Not audited by a third party/,/Do not use real funds/]) {
    assert.match(html, phrase)
  }
}
const flow = read('402/index.html').split('id="flow"')[1].split('</section>')[0]
assert.doesNotMatch(flow, /class="step"|<button|traveller|class="clip"/)
assert.match(flow, /href="[^"]*\/#purchase"/)
assert.match(flow, /class="buyer"><b>Agent<\/b>[^]*class="wallet">[^]*href="#device"[^]*class="store"><b>Seller<\/b>/)
const strip = [...flow.matchAll(/<li data-kind="(\w+)"[^>]*>([^]*?)<\/li>/g)]
assert.deepEqual(strip.map(row => row[1]), ['asks','asks','answers','checks','pays','asks','answers','answers'])
for (const [, kind, row] of strip) {
  assert.equal(row.includes('class="wire"'), kind === 'asks' || kind === 'answers')
  if (kind === 'pays') assert(!row.includes('Seller'))
}
for (const fact of ['HTTP 402', 'x402', '24-hour limit', 'shielded Zcash', 'No public seller has been tested.']) {
  assert(flow.includes(fact))
}
const setup = read('402/index.html').split('id="isolation"')[1].split('</section>')[0]
for (const term of ['spending key','native Linux','WSL','sudo','doas','container runtime','logs','only root','Docker Compose']) {
  assert(setup.includes(term), 'Missing setup condition '+term)
}
const picture = setup.match(/<figure id="accounts"[^>]*>([^]*?)<\/figure>/)?.[1]
assert(picture, 'Missing shared account picture')
for (const text of ["Agent's account", "Daemon's account", 'Spending key', 'Limits', 'Spending record',
  'Saved payment address', 'Rules', 'This holds only with this setup.', 'href="#setup"', 'href="#evidence"']) {
  assert(picture.includes(text), 'Missing in account picture: '+text)
}
const attempts = [...setup.matchAll(/<button [^>]*aria-controls="accounts"[^>]*>([^]*?)<\/button>/g)]
assert.equal(attempts.length, 5)
assert.deepEqual(attempts.map(([tag]) => tag.includes('aria-pressed="true"')), [true,false,false,false,false])
for (const [i, outcome] of [
  'The agent account cannot read the spending key.', 'The agent cannot raise them.',
  'The agent cannot reset its spending history.', 'A different address stops the payment.',
  'The agent can spend its full allowance.'
].entries()) assert(attempts[i][1].includes(outcome))
assert.match(attempts[4][0], /data-allowance/)
assert.doesNotMatch(setup, /\shidden[ =>]|✓/)
assert.match(setup, /The saved address sits in the daemon's account\. A request with a different address is refused\./)
assert.match(setup, /id="setup"[^]*Required setup[^]*This holds only with this setup\. Use native Linux/)
console.log('PASS  Static three-lane purchase, five visible attempts, account boundary, setup and evidence')
const pay = read('pay/index.html')
const option = pay.split('id="payment"')[1].split('</section>')[0]
assert.equal(option.match(/<article\b/g)?.length, 1)
assert.equal(pay.match(/The token has no value\./g)?.length, 1, 'Repeat token disclaimer')
assert.doesNotMatch(pay, /the agent would pay/i)
assert.match(pay, /Deployed[^]*Simulated[^]*Not built yet/)
assert.match(read('docs/index.html'), /mock dollar token payouts in the hackathon demo/i)
const sale = pay.split('id="sale"')[1].split('</section>')[0]
assert(sale.includes('class="timeline"'), 'Missing invoice timeline')
assert.match(sale, /Illustration[^]*No funds move\./)
assert.equal(sale.match(/<button\b[^>]* hidden>Replay<\/button>/g)?.length, 1)
assert.equal(pay.match(/id="receipt"/g)?.length, 1)
assert(sale.includes('id="receipt"'))
const milestones = [...sale.matchAll(/<li><b>([^<]+)<\/b><h3>([^<]+)<\/h3><p>([^]*?)<\/p><\/li>/g)]
assert.deepEqual(milestones.map(m => m.slice(1, 3)), [
  ['Issued', 'Offer the page'], ['Payment seen', 'Match the payment'], ['Delivered', 'Deliver once']
])
for (const milestone of milestones) assert.match(milestone[3], /\bwould\b/)
const payout = sale.split('</ol>')[1]
assert.match(payout, /class="payout"[^]*Zcash confirmations[^]*Payout queued/)
assert.equal(payout.match(/<i><\/i>/g)?.length, 3)
assert.match(sale, /after three Zcash confirmations/)
assert.doesNotMatch(pay, /class="step"/)
console.log('PASS  Static invoice stages, separate confirmation rail and replay')
assert.match(option, /Hackathon demo design[^]*DeegaLabs team would hold the ZEC[^]*mock dollar tokens on BSC testnet/)
assert.match(pay, /have not run together end to end/)
const privacy = pay.split('id="privacy"')[1].split('</section>')[0]
assert.match(privacy, /Who sees what/)
assert.equal(privacy.match(/scope="row"/g).length, 7)
assert.equal(privacy.match(/role="cell"/g).length, 21)
const viewers = privacy.match(/<div class="viewers"[^>]* hidden>([^]*?)<\/div>/)?.[1]
assert(viewers, 'Missing progressively enhanced viewer picker')
const labels = [...privacy.matchAll(/scope="row">([^<]+)<\/th>/g)].map(m => m[1])
const choices = [...viewers.matchAll(/<button aria-pressed="(true|false)">([^<]+)<\/button>/g)]
assert.deepEqual(choices.map(m => m[2]), ['All', ...labels])
assert.deepEqual(choices.map(m => m[1]), ['true', ...labels.map(() => 'false')])
assert.doesNotMatch(privacy.split('<table')[1].split('</table>')[0], /\shidden\b/)
console.log('PASS  Warnings, setup, demo payout, viewer picker, visibility table, checkout and two explorer links')

const main = read('index.html').split('<main id="content" tabindex="-1">')[1].split('</main>')[0]
assert.doesNotMatch(main, /How the shop would be paid|Who sees what|id="(?:privacy|payment)"|<table role="table"|\bprivate\b/i)
const cards = main.split('class="grid products"')[1].split('<section')[0]
for (const path of ['/402/', '/pay/']) assert(cards.includes('<h2><a href="'+config.baseUrl.replace(/\/$/, '')+path+'">'))
const status = main.split('id="status"')[1].split('</section>')[0]
assert.deepEqual([...status.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(m => m[2]), ['Docs'])
assert.match(status, /The settlement contract and the mock dollar token are on BSC testnet\./)
const { shop } = names(config)
if (shop.endsWith(' Pay')) {
  const heading = shop.slice(0, -3) + '<span class="gold">Pay</span>'
  assert(cards.includes(heading))
  assert(main.includes('<b>'+heading+'</b>'))
  assert(main.includes('<th scope="col">'+heading+'</th>'))
  assert(pay.includes('<span>'+heading+'</span></a>'))
  assert(read('docs/index.html').includes('<h2>'+heading+'</h2>'))
}
const player = main.match(/<section id="purchase"[^>]*>[^]*?<\/section>/)?.[0]
assert(player)
assert.match(player, /Illustration[^]*The two products have not run together end to end\./)
const steps = player.match(/<ol id="steps"[^>]*>([^]*?)<\/ol>/)[1]
const rows = [...steps.matchAll(/<li data-step="(\d+)"[^>]*>([^]*?)<\/li>/g)]
assert.deepEqual(rows.map(row => +row[1]), Array.from({ length: 13 }, (_, i) => i + 1))
for (const [, number, row] of rows) {
  assert(row.includes('>'+number+'</span>'))
  assert.match(row, /class="caption">[^<]+<\/span>/)
  assert.match(row, /class="label-text">[^<]{1,16}<\/span>/)
}
for (const scene of ['Ask','Charge','Check','Pay','Deliver']) assert(steps.includes('>'+scene+'</span>'))
assert.match(steps, /price and memo[^]*402: pay first[^]*24-hour limit[^]*invoice address/i)
assert.match(player, /What if the address is wrong\?/i)
assert.match(steps, /Stops here/)
const payment = rows.filter(([tag]) => tag.includes('data-kind="pays"'))
assert.equal(payment.length, 1)
assert.equal(payment[0][1], '7')
assert.match(payment[0][2], /Zcash network<\/span>/)
for (const page of [main, pay]) {
  assert.equal(page.match(/a short note sent with the payment/g)?.length, 1)
}
assert.equal(player.match(/<button aria-label=/g).length, 5)
assert.equal(player.match(/aria-current="step"/g).length, 1)
assert.match(player, /aria-live="polite"/)
const words = main.replace(player, '').replace(/<[^>]+>/g, ' ').match(/[\p{L}\d]+(?:[’'-][\p{L}\d]+)*/gu).length
assert(words <= 170, words+' words outside player')
console.log(`PASS  Local script, 13 static purchase steps, five scenes, ${words} home words outside player`)

const renamed = { ...config, family: 'Linden', agentName: 'Birch Runner', shopName: 'Willow Store', noindex: false }
try {
  build(renamed)
  const originals = Object.values(names(config))
  const generated = files()
  for (const file of generated) {
    const data = (file + '\n' + read(file)).toLowerCase()
    for (const old of originals) assert(!data.includes(old.toLowerCase()), 'Previous name in '+file)
  }
  for (const [page, name] of [['index.html',renamed.family],['402/index.html',renamed.agentName],['pay/index.html',renamed.shopName]]) {
    const html = read(page)
    assert(html.includes('<title>'+name))
    assert(html.includes('· '+name+'">'))
    assert(html.split('<body')[1].includes(name))
  }
  assert(read('index.html').includes('<b>'+renamed.shopName+'</b>'))
  for (const page of pages) assert(!read(page).includes(robotTag))
  console.log(`PASS  Rename across all ${generated.length} output files and noindex switch`)
} finally {
  build()
}
