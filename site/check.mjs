import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { homedir, tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import {
  closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync,
  readdirSync, readFileSync, rmSync, statSync, writeFileSync
} from 'node:fs'
import { join, posix } from 'node:path'
import { build, config, dist, names } from './build.mjs'

const files = () => readdirSync(dist, { recursive: true })
  .filter(path => statSync(join(dist, path)).isFile())
const read = path => readFileSync(join(dist, path), 'utf8')
const banned = /quantum|trustless|anonymous|untraceable|unhackable|production-ready|without showing who they are|—/i
const explorer = /^https:\/\/testnet\.bscscan\.com\/address\/0x[\da-f]{40}$/i
const robotTag = '<meta name="robots" content="noindex">'
const explorers = new Set()
let links = 0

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
    .replace(/<[^>]*>/g,'').replace(/&nbsp;|&#(?:32|160|xA0);/gi,' ')
  assert.doesNotMatch(body, new RegExp(family + '\\s*(402|Pay)'), 'Spaced or unstyled name')
}

const facts = [
  'Testnet only.',
  'In the January demo, the DeegaLabs team would hold the test ZEC and pay the shop from its own test dollars.',
  'The payout to the shop would be public on BNB Chain testnet.',
  'The two products have not run together end to end.'
]
function checkLimits(html) {
  const words = section => section.replace(/<[^>]*>/g,'').replace(/\s+/g,' ')
  const limits = html.match(/<section id="limits">[^]*?<\/section>/)?.[0]
  assert(limits, 'Missing Limits')
  for (const fact of facts) {
    assert(words(limits).includes(fact), 'Missing fact: '+fact)
    assert.equal(words(html).split(fact).length, 2, 'Repeated fact: '+fact)
  }
}

build()
checkLimits(read('index.html'))
const output = files()
const pages = output.filter(path => path.endsWith('.html'))
assert.deepEqual(pages.sort(), ['402/index.html','404.html','docs/index.html','index.html','pay/index.html'])
const script = 'assets/motion.js'
assert.deepEqual(output.filter(path => /\.[cm]?js$/i.test(path)), [script])
const motion = read(script)
assert(motion.trim(), 'Empty motion script')
assert.match(motion, /\.animate\(/)
assert.match(motion, /prefers-reduced-motion/)
assert.match(motion, /visibilitychange/)
assert.doesNotMatch(motion, /innerHTML|outerHTML|insertAdjacentHTML|document\s*\.\s*write|DOMParser|fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|(?:import|Function)\s*\(|eval|localStorage|sessionStorage|indexedDB|cookie|location|URLSearchParams|\.\s*style\b/i)
for (const name of Object.values(names(config))) assert(!motion.includes(name))
const ids = new Map()
for (const page of pages) {
  const html = read(page)
  checkNames(html, config)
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
  const footer = html.split('<footer>')[1].split('</footer>')[0]
  const plain = footer.replace(/<[^>]*>/g,'').replace(/\s+/g,' ')
  const resource = {'402/index.html':'Required setup','pay/index.html':'What works today'}[page]
  if (!resource && page !== 'index.html') assert(plain.includes('Testnet only.'))
  for (const text of ['Your agent asks. Your rules decide.', 'Products','Understand',
    ...(resource ? ['Resources',resource] : ['Status','Not audited by a third party. Do not use real funds.']),
    'by DeegaLabs', 'Back to top']) {
    assert(plain.includes(text), page+' footer: '+text)
  }
  assert.doesNotMatch(footer, /mailto:|github|\b20\d\d\b/i)
  for (const path of ['/402/','/pay/','/#audience', '/pay/#privacy','/402/#isolation','/docs/','#top']) assert(footer.includes(path + '"'))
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
for (const [page, stage] of [['index.html', /Pre-alpha[^]*TESTNET DEMO, IN DEVELOPMENT/], ['402/index.html',/Pre-alpha/], ['pay/index.html',/In development/]]) {
  const html = read(page)
  for (const phrase of [stage,/Testnet only/,/Not audited by a third party/,/Do not use real funds/]) {
    assert.match(html, phrase)
  }
}
const agent = read('402/index.html')
const words = html => html.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim()
const section = id => agent.split('id="'+id+'">')[1].split('</section>')[0]
const flow = section('flow')
assert.doesNotMatch(agent, /Build from source|Do you sell pages|<button|class="(?:summary|picker)"|github/i)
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

assert.match(motion,/travel\(floor,'coin',\['pay'\]/)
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
  '25.9 s','Median of 20 local runs on a Ryzen 7 5700X3D','2026-11-20']) assert(words(section('evidence')).includes(fact),fact)
assert.match(words(section('limits')), /The seller sees the request.[^]*You can pause new payments. You cannot recall a payment once the daemon sends it./)
console.log('PASS  Three purchase scenes, five attempts, required setup, evidence and limits')
const pay = read('pay/index.html')
const shop = names(config).shop
const paySection = id => pay.split('<section id="'+id+'">')[1]?.split('</section>')[0] ?? ''
function once(html, fact) {
  assert.equal(words(html).split(fact).length, 2, 'Missing or repeated: '+fact)
}
assert.doesNotMatch(pay, /the agent would pay|How the shop would be paid|Do your buyers use agents/i)
assert.match(read('docs/index.html'), /mock dollar token payouts in the hackathon demo/i)
once(pay, 'Sell pages for shielded Zcash. Deliver each one once.')
once(pay, shop+' would give your shop an invoice, match the payment and tell your server when to release the page.')
once(pay, 'In development. Testnet only. Not audited by a third party. Do not use real funds.')
once(pay, 'The fixed demo rate is not a market price.')
const invoice = pay.match(/<figure class="invoice">([^]*?)<\/figure>/)?.[1] ?? ''
assert(invoice.includes('aria-label="Demo invoice, Testnet. Market page, Example shop. $2.00, 0.0412 ZEC."'), 'Missing invoice description')
assert.deepEqual([...invoice.matchAll(/<text\b[^>]*>(.*?)<\/text>/g)].map(m => m[1]),
  ['Demo invoice','Testnet','Market page','Example shop','$2.00','0.0412 ZEC'])

const sale = paySection('sale')
assert.match(sale, /<button class="transport" aria-label="Replay" hidden>/)
const stops = sale.split('<ol class="stops">')[1]?.split('</ol>')[0] ?? ''
assert.deepEqual([...stops.matchAll(/<h3>(.*?)<\/h3>/g)].map(m => m[1]), ['Issued','Payment seen','Delivered'])
const payout = sale.split('<div class="payout">')[1]?.split('<div class="sale-notes">')[0] ?? ''
once(payout,'Then the shop is paid')
once(payout,'January demo, being built')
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
assert.match(today, /Deployed[^]*Simulated[^]*Not built yet/)
for (const fact of [
  'The settlement contract and the mock dollar token are on BSC testnet.',
  'The explorer has not verified the source code yet.',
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
assert.match(privacy, /<button class="viewers" aria-pressed="true" hidden>All viewers<\/button>/)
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
assert.doesNotMatch(home, /Illustration|data-(?:prev|next|play)\b|>\s*(?:Previous|Play|Next)\s*<|aria-label="(?:Previous|Play|Next)"/i)
assert.match(home, /Watch one purchase[^]*I run a shop[^]*I run an agent[^]*id="purchase"[^]*class="products grid"[^]*id="audience"[^]*id="limits"/)
assert.match(player, /role="switch" aria-checked="false">Technical view/)
assert.match(player, /role="switch" aria-checked="false">What if the address is wrong\?/)
assert.match(player, /Stops here\. Nothing leaves the wallet\./)
assert.match(player, /aria-live="polite"/)
const beats = ['Ask','Charge','Check','Pay','Deliver']
assert.deepEqual([...player.matchAll(/<button>(\w+)<\/button>/g)].map(m => m[1]), beats)
assert.equal(player.match(/<button\b/g).length, 8)
const list = player.match(/<ol id="steps"[^>]*>([^]*?)<\/ol>/)?.[1]
assert(list)
const rows = [...list.matchAll(/<li ([^>]+)>\s*<b>(\w+)<\/b> <span>([^]*?)<\/span><\/li>/g)]
  .map(([,fields,title,copy],i) => {
    const row = Object.fromEntries([...fields.matchAll(/data-(\w+)="([^"]+)"/g)].map(m => m.slice(1)))
    assert.equal(+row.step, i + 1)
    assert.equal(beats[row.scene], title)
    assert(row.caption && row.tag && copy.trim() && +row.ms > 0)
    return row
  })
assert.deepEqual(rows.map(r => r.cargo), [
  'request','request','request','invoice','price','checks','coin','request',
  'request','search','stamp','page','page','confirm','token'
])
const duration = rows.reduce((total,r) => total + Number(r.ms),0)
assert(duration >= 12000 && duration <= 16000)
assert.match(list, /402: pay first[^]*24-hour limit[^]*shielded Zcash \(ZEC\)[^]*invoice address[^]*three Zcash confirmations[^]*mock dollar token/)
assert.deepEqual(rows.filter(r => r.kind === 'pays').map(r => [r.cargo,r.from,r.to]), [['coin','wallet','network']])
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
    'viewing key, cannot spend','Settlement contract, mock dollar','January demo, being built',
    "the agent's wallet",'buys for its owner','Pay first','sender and amount stay hidden',
    'confirms the payment for the shop','BNB Chain testnet','test dollars for the shop']) {
    assert(svg.replace(/<\/text><text y="\d+">/g,' ').includes(tag), 'Missing tag '+tag)
  }
}
// Require both the playback boundary and independent CSS suppression of every payment cue.
assert.match(motion,/const check = steps\.findIndex\(row => row\.dataset\.kind === 'checks'\)/)
assert.match(motion,/toggle\.ariaChecked === 'true' \? check : steps\.length - 1/)
assert.match(motion,/function play\(i = 0, until = last\(\)\)/)
assert.match(motion,/if \(i < until\) play\(i\+1,until\)/)
assert.match(motion,/button\.disabled = index > \+steps\[last\(\)\]\.dataset\.scene/)
assert.match(motion,/toggle\.addEventListener\('click'[^]*classList.toggle\('wrong'\)[^]*toggle.ariaChecked = String\(wrong\)[^]*play\(\)/)
const suppressed = css.match(/\.wrong :is\(([^)]+)\) \{ display: none !important; \}/)?.[1].split(',')
for (const cue of ['[data-piece=coin]','[data-route=pay] .lit-rail','.still','.paid','[data-piece=token]']) {
  assert(suppressed?.includes(cue), 'Refusal must hide '+cue)
}
assert.match(css,/\[data-route=pay\] \.lit-rail \{ stroke: var\(--g\)/)
console.log(`PASS  ${duration} ms, five beats, two layouts, network endpoint, refusal, both label sets and Limits`)

// Run in a temporary local Firefox profile. The iframe renders the actual
// generated page and its CSP, fonts and script at each viewport size.
async function measureHome() {
  const [frame, fallback] = document.querySelectorAll('iframe')
  const doc = frame.contentDocument
  const find = selector => doc.querySelector(selector)
  const check = (pass, message) => {
    if (!pass) throw Error(frame.width + 'px ' + message)
  }
  await Promise.all([doc.fonts.ready, fallback.contentDocument.fonts.ready])
  const toggle = find('button.technical')
  check(toggle.offsetHeight, 'technical switch missing')
  for (const [width,height] of [[1366,650],[1280,900],[1024,768],[768,1024],[390,844],[320,720]]) {
    for (const viewport of [frame, fallback]) {
      viewport.width = width
      viewport.height = height
      viewport.getBoundingClientRect()
    }
    const staticDoc = fallback.contentDocument
    check(!staticDoc.querySelector('.ready') && staticDoc.querySelector('.legend').offsetHeight, 'missing fallback labels')
    check(staticDoc.documentElement.scrollWidth <= width, 'no-script home overflows')
    const heights = () => ['body','#purchase','.stage','.controls'].map(sel => find(sel).getBoundingClientRect().height)
    const before = heights()
    for (const detailed of [false,true]) {
      check(toggle.ariaChecked === String(detailed), 'switch state')
      check(doc.documentElement.scrollWidth <= width, 'home overflows')
      check(heights().every((h,i) => h === before[i]), 'technical switch changed layout height')
      const svg = find(width < 768 ? '.phone' : '.wide')
      const bounds = svg.getBoundingClientRect()
      check(bounds.width > 0, 'drawing missing')
      const labels = svg.querySelectorAll('.captions ' + (detailed ? '.technical' : '.plain') + ' text')
      for (const label of labels) {
        const r = label.getBoundingClientRect()
        check(r.width && r.left >= bounds.left && r.right <= bounds.right && r.top >= bounds.top && r.bottom <= bounds.bottom, 'clipped label '+label.textContent)
        if (width === 1280 || width === 390) {
          check(parseFloat(getComputedStyle(label).fontSize)*label.getScreenCTM().a >= 13, 'small label '+label.textContent)
        }
      }
      for (const gold of doc.querySelectorAll('.gold')) {
        const style = getComputedStyle(gold)
        check(style[gold.localName === 'tspan' ? 'fill' : 'color'] === 'rgb(244, 183, 40)', 'incorrect gold')
      }
      toggle.click()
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
      if (width === 390) check(doc.body.scrollHeight < 5000,'phone page too tall')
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
          const size = parseFloat(getComputedStyle(label).fontSize)*label.getScreenCTM().a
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
      if (script && !phone) {
        for (const item of picker.slice(1).concat(picker[0])) {
          item.click()
          const live = find('#privacy [aria-live]').textContent
          check(item.ariaPressed === 'true' && picker.filter(b => b.ariaPressed === 'true').length === 1,'viewer selection')
          check(item === picker[0] ? live === 'Showing all viewers.' :
            item.closest('tr').classList.contains('selected') && [...item.closest('tr').cells].every(c => live.includes(c.textContent)), 'viewer announcement')
        }
      }
      if (phone && script) details.forEach((row,i) => row.open = i === 0)
    }
    if (!script) continue
    const sale = find('#sale')
    button.focus()
    check(doc.activeElement === button && getComputedStyle(button).outlineStyle !== 'none','transport focus')
    if (button.ariaLabel === 'Replay') button.click()
    check(button.ariaLabel === 'Pause','play')
    button.click()
    const animations = sale.getAnimations({subtree:true})
    const end = Math.max(...animations.map(a => a.effect.getComputedTiming().endTime))
    check(end > 0 && end < 6000 && animations.every(a => a.playState === 'paused') && button.ariaLabel === 'Resume','pause or duration')
    button.click()
    check(button.ariaLabel === 'Pause' && animations.every(a => a.playState === 'running'),'resume')
    const last = animations.find(a => a.effect.getComputedTiming().endTime === end)
    const done = new Promise(resolve => last.addEventListener('finish',resolve,{once:true}))
    animations.forEach(a => a.finish())
    await done
    check(button.ariaLabel === 'Replay' && !sale.getAnimations({subtree:true}).length,'did not finish')
    button.setAttribute('aria-disabled','true')
    button.click()
    check(!sale.getAnimations({subtree:true}).length,'disabled replay started')
  }
}

function checkLayout() {
  const cache = join(homedir(), '.cache/ms-playwright')
  const firefox = process.env.FIREFOX_BIN || (existsSync(cache) && readdirSync(cache)
    .filter(dir => /^firefox-\d+$/.test(dir)).map(dir => join(cache,dir,'firefox/firefox')).find(existsSync)) || 'firefox'
  const temp = mkdtempSync(join(tmpdir(), 'site-check-'))
  try {
    const profile = join(temp, 'profile')
    mkdirSync(profile)
    writeFileSync(join(profile,'user.js'), [
      'user_pref("browser.dom.window.dump.enabled", true);',
      'user_pref("ui.prefersReducedMotion", 0);',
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
      <iframe class="pay-frame" scrolling="no" src="pay/index.html"></iframe>
      <iframe class="pay-frame" scrolling="no" sandbox="allow-same-origin" src="pay/index.html"></iframe>
      <script>${checkRails}
      onload = () => (${measureHome})().then(${measureAgent}).then(${measurePay}).then(() => dump('LAYOUT OK\\n'),
        e => dump('LAYOUT FAIL ' + e.message + '\\n')).finally(() => window.close())</script>`)
    const log = join(temp, 'browser.log')
    const fd = openSync(log, 'w')
    try {
      const result = spawnSync(firefox,['-headless','-no-remote','-profile',profile,pathToFileURL(file).href],
        { stdio:['ignore',fd,fd], timeout:20000 })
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
checkLayout()
console.log('PASS  Firefox /pay rails, text, targets, visibility, controls and overflow with and without script at 1280, 1024, 768, 390 and 320')
console.log('PASS  Firefox /402 routes, wall, text, targets and overflow with and without script at 1280, 1024, 768, 390 and 320')
console.log('PASS  Firefox home widths, label sizes, gold and Technical view height at 1366, 1280, 1024, 768, 390 and 320')

const renamed = { ...config, family: 'Linden', noindex: false, checkoutUrl:'https://example.invalid/checkout' }
const nextNames = names(renamed)
try {
  build(renamed)
  assert(read('pay/index.html').includes('href="'+renamed.checkoutUrl+'">See the demo checkout</a>'))
  const originals = Object.values(names(config))
  const generated = files()
  for (const file of generated) {
    const data = (file + '\n' + read(file)).toLowerCase()
    for (const old of originals) assert(!data.includes(old.toLowerCase()), 'Previous name in '+file)
  }
  for (const [page, name] of [['index.html',renamed.family],['402/index.html',nextNames.agent],['pay/index.html',nextNames.shop]]) {
    const html = read(page)
    assert(html.includes('<title>'+name))
    assert(html.includes('· '+name+'">'))
    assert(html.split('<body')[1].replace(/<[^>]*>/g,'').includes(name))
  }
  for (const page of pages) {
    checkNames(read(page), renamed)
    const footer = read(page).split('<footer>')[1].replace(/<[^>]*>/g,'')
    for (const name of Object.values(nextNames)) assert(footer.includes(name))
  }
  const renamedHome = read('index.html')
  for (const name of [nextNames.agent,nextNames.shop]) {
    const scene = renamedHome.replace(/<\/?tspan[^>]*>/g,'')
    assert.equal(scene.split('class="object-name">'+name+'</text>').length,3)
    assert(renamedHome.replace(/<[^>]*>/g,'').includes('See '+name))
  }
  for (const page of pages) assert(!read(page).includes(robotTag))
  console.log(`PASS  Rename across all ${generated.length} output files and noindex switch`)
} finally {
  build()
}
