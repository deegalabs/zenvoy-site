import { documentation } from './docs.mjs'
import { targetStyles } from './world.mjs'
import { sale, visibility } from './sale.mjs'
import { account } from './agent.mjs'
import { purchase } from './purchase.mjs'
import { appendFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const here = import.meta.dirname
export const dist = join(here, 'dist')
export const config = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'))
const template = file => readFileSync(join(here, 'templates', file), 'utf8').trim()
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const render = (file, fields) => template(file).replace(/{{(\w+)}}/g, (_, key) => {
  if (!Object.hasOwn(fields, key)) throw new Error(`Unknown field in ${file}: ${key}`)
  return fields[key]
})

export function names({ family }, context = 'plain') {
  const tag = context === 'svg' ? 'tspan' : 'span'
  const product = suffix => {
    if (context === 'plain') return family + suffix
    const label = escape(family) + `<${tag} class="gold">${suffix}</${tag}>`
    return context === 'svg' ? label : `<span class="product">${label}</span>`
  }
  return { family: context === 'plain' ? family : escape(family), agent: product('402'), shop: product('Pay') }
}

function desktopFields({ features, desktopDownloads }, agent, routes) {
  const flags = ['desktop', 'desktopDownload', 'docs']
  for (const key of Object.keys(features)) {
    if (!flags.includes(key)) throw new Error('Unknown feature flag: ' + key)
  }
  for (const key of flags) {
    if (typeof features[key] !== 'boolean') throw new Error(key + ' must be a boolean')
  }

  const platforms = {
    linux: ['Linux', 'M5 8l4 4-4 4m6 0h5'],
    windows: ['Windows', 'M2 9h20M6 5v4'],
    macos: ['macOS', 'M2 14h20M12 18v3m-5 0h10']
  }
  for (const key of Object.keys(desktopDownloads)) {
    if (!Object.hasOwn(platforms, key)) throw new Error('Unknown desktop platform: ' + key)
  }
  const items = Object.entries(platforms).map(([key, [name, path]]) => {
    const url = desktopDownloads[key]
    if (url !== null && (typeof url !== 'string' || !/^https:\/\/[^/]/i.test(url) || /[\s\\]/.test(url) || !URL.canParse(url))) {
      throw new Error(name + ' download requires an HTTPS URL or null')
    }
    const icon = `<svg aria-hidden="true" viewBox="0 0 24 24">
      <rect x="2" y="3" width="20" height="15" rx="2"/><path d="${path}"/></svg>`
    const label = url === null
      ? `<strong>${name}</strong> <span>Not available yet</span>`
      : `<a class="cue" href="${escape(url)}">Download for ${name}</a>`
    return `<li>${icon}${label}</li>`
  })
  const downloads = features.desktopDownload ? `<ul class="downloads">${items.join('\n')}</ul>` : ''
  const desktopDocs = features.docs
    ? `<a class="cue" href="${routes.docs}402/desktop/">Guide to the preview screens</a>` : ''
  return {
    desktop: features.desktop ? render('desktop.html', { agent, downloads, desktopDocs }) : '',
    desktopLink: features.desktop
      ? `<a class="desktop-link" href="${routes.agent}#desktop">Desktop app in preview</a>` : ''
  }
}

export function build(settings = config) {
  const raw = names(settings)
  const { family, agent, shop } = names(settings, 'html')
  const base = escape(settings.baseUrl.replace(/\/$/, ''))
  const routes = { home: base + '/', agent: base + '/402/', shop: base + '/pay/', docs: base + '/docs/' }
  const link = (url, label) => `<a href="${url}">${label}</a>`
  const { checkoutUrl } = settings
  if (checkoutUrl !== null && new URL(checkoutUrl).protocol !== 'https:') {
    throw new Error('The checkout requires an HTTPS URL.')
  }

  const { xHandle } = settings
  if (xHandle !== null && !/^\w{1,15}$/.test(xHandle)) throw new Error('The X handle takes letters, digits and underscores.')
  const profile = xHandle === null ? '' :
    `<a class="x" aria-label="@${xHandle} on X" href="https://x.com/${xHandle}" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/></svg><span>@${xHandle}</span></a>`

  const contracts = [
    ['Settlement contract', '0x4E4fB71156Fbe863531fc77B44da4071dC87a283'],
    ['Mock dollar token', '0xDD1e1664dC44E4B09F085fF0932fa17836b18cF5']
  ]
  const networkStage = escape(settings.networkStage)
  const receipt = template('receipt.svg')
  const splitHeading = settings.networkStage.length > 8
  const fields = {
    ...desktopFields(settings, agent, routes),
    family, agent, shop, homeUrl: routes.home, agentUrl: routes.agent, shopUrl: routes.shop, docsUrl: routes.docs,
    mark: template('mark.svg'), objects: template('objects.svg'), device: template('device.svg'), receipt,
    invoice: render('invoice.svg', {
      receipt, networkStage, titleY: splitHeading ? -114 : -96, stageY: splitHeading ? -89 : -96
    }),
    transport: template('transport.html'),
    checkout: checkoutUrl ? `<a class="button" href="${escape(checkoutUrl)}">See the demo checkout</a>` : '',
    robots: settings.noindex === false ? '' : '<meta name="robots" content="noindex">',
    agentAudience: 'For agent owners',
    shopAudience: 'For shops',
    networkStage,
    testnet: networkStage + (networkStage === 'Testnet' ? ' only.' : '.'),
    payoutNetwork: escape(settings.payoutNetwork),
    sellers: `So far, ${agent} has paid only test sellers run by the project.`,
    deployed: `The ${contracts.map(([name]) => name.toLowerCase()).join(' and the ')} are on BSC testnet.`,
    memo: 'a short note sent with the payment',
    profile,
    privacyTitle: 'Who sees what',
    isolationTitle: 'If the agent is hijacked',
    early: 'Pre-alpha',
    stage: 'In development',
    together: 'The two products have not run together end to end.',
    wallet: 'Payment with a wallet has not been tested yet.',
    warning: 'Not audited by a third party. Do not use real funds.',
    condition: 'This holds only with this setup.',
    addressCheck: "The saved address sits in the daemon's account. A request with a different address is refused.",
    readKey: 'Read the spending key',
    visibility: 'The seller sees the request.',
    shieldAmount: 'Shielding hides the amount from public view.',
    identity: 'The shielded payment hides the buyer’s Zcash address and balance.',
    contracts: contracts.map(([label, address]) => link('https://testnet.bscscan.com/address/'+address,
      '<span class="cue">'+label+'</span><code>'+address+'</code>')).join('\n')
  }
  const svg = names(settings, 'svg')
  Object.assign(fields, account(), purchase(fields, svg), sale(svg.shop), visibility(render('visibility.html', fields)))
  fields.viewers = render('viewers.html', fields)
  const docs = settings.features.docs
  const pages = [
    ['home', 'index.html', family, 'Zcash payments for agents and shops'],
    ['agent', '402/index.html', escape(raw.agent), 'Zcash payments for agent owners'],
    ['shop', 'pay/index.html', escape(raw.shop), 'Zcash checkout for shops'],
    ...(docs ? documentation(fields, settings.features, render) : [['docs', 'docs/index.html', family, 'Documentation']]),
    ['missing', '404.html', family, 'Page not found']
  ]
  rmSync(dist, { recursive: true, force: true })
  cpSync(join(here, 'assets'), join(dist, 'assets'), { recursive: true })
  appendFileSync(join(dist, 'assets/style.css'), targetStyles())
  for (const [id, path, name, subject, content = render(id + '.html', fields)] of pages) {
    const sections = [...content.matchAll(/<section id="(\w+)">\s*<h2>([^<]+)<\/h2>/g)]
    const tool = id === 'agent' || id === 'shop'
    const sectionNav = tool ? '<nav aria-label="Sections">' +
      sections.map(([, anchor, title]) => link('#'+anchor, title)).join('') + '</nav>' : ''
    const guide = id === 'agent' ? '402/first-payment/' : 'pay/sale/'
    const docsUrl = docs && tool ? routes.docs + guide : routes.docs
    const current = id === 'docs' && path !== 'docs/index.html' ? 'location' : 'page'
    const nav = Object.entries({ agent, shop, docs: 'Docs' })
      .map(([key, label]) => {
        const url = key === 'docs' ? docsUrl : routes[key]
        return key === id ? `<a href="${url}" aria-current="${current}">${label}</a>` : link(url, label)
      }).join('')
    const status = fields.testnet + ' ' + fields.warning
    const html = render('layout.html', {
      ...fields, content, nav, name, subject, docsUrl,
      sectionNav: tool
        ? sectionNav + '<details class="menu"><summary>Sections</summary>' + sectionNav + '</details>'
        : '',
      currentHome: id === 'home' ? ' aria-current="page"' : '',
      footerStatus: tool
        ? '<strong>Resources</strong>' + (id === 'shop' ? link('#today', 'What works today') : link('#setup', 'Required setup'))
        : `<strong>Status</strong>\n        <p>${status}</p>`,
      assets: '../'.repeat(path.split('/').length - 1) + 'assets'
    })
    mkdirSync(dirname(join(dist, path)), { recursive: true })
    writeFileSync(join(dist, path), html + '\n')
  }
}

if (import.meta.main) build()
