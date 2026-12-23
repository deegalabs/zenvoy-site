import { account } from './agent.mjs'
import { purchase } from './purchase.mjs'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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

  const contracts = [
    ['Settlement contract', '0x4E4fB71156Fbe863531fc77B44da4071dC87a283'],
    ['Mock dollar token', '0xDD1e1664dC44E4B09F085fF0932fa17836b18cF5']
  ]
  const fields = {
    family, agent, shop, homeUrl: routes.home, agentUrl: routes.agent, shopUrl: routes.shop, docsUrl: routes.docs,
    mark: template('mark.svg'), objects: template('objects.svg'), device: template('device.svg'), receipt: template('receipt.svg'),
    checkout: checkoutUrl ? `<a class="button" href="${escape(checkoutUrl)}">See the demo checkout</a>` : '',
    robots: settings.noindex === false ? '' : '<meta name="robots" content="noindex">',
    agentAudience: 'For agent owners',
    shopAudience: 'For shops',
    testnet: 'Testnet only.',
    worth: 'The token has no value.',
    audienceTitle: 'Who it is for',
    sellers: `So far, ${agent} has paid only test sellers run by the project.`,
    deployed: `The ${contracts.map(([name]) => name.toLowerCase()).join(' and the ')} are on BSC testnet.`,
    memo: 'a short note sent with the payment',
    privacyTitle: 'Who sees what',
    isolationTitle: 'If the agent is hijacked',
    early: 'Pre-alpha',
    stage: 'In development',
    paymentRequired: 'HTTP 402, a message that means payment is required.',
    together: 'The two products have not run together end to end.',
    walletBuyer: 'The buyer could use a Zcash wallet without an AI shopping agent.',
    wallet: 'Payment with a wallet has not been tested yet.',
    warning: 'Not audited by a third party. Do not use real funds.',
    condition: 'This holds only with this setup.',
    addressCheck: "The saved address sits in the daemon's account. A request with a different address is refused.",
    readKey: 'Read the spending key',
    visibility: 'The seller sees the request.',
    shieldAmount: 'Shielding hides the amount from public view.',
    identity: 'The shielded payment hides the buyer’s Zcash address and balance.',
    contracts: contracts.map(([label, address]) => link('https://testnet.bscscan.com/address/'+address,
      label+' ↗<code>'+address+'</code>')).join('\n')
  }
  Object.assign(fields, account(), purchase(fields, names(settings, 'svg')))
  // Derive both sets of mobile labels from the accessible table headings.
  const table = render('visibility.html', fields)
  const viewers = [...table.matchAll(/<th role="rowheader" scope="row">(.*?)<\/th>/g)]
  fields.viewers = viewers.map(([, label]) => `<button aria-pressed="false">${label}</button>`).join('')
  const columns = [...table.matchAll(/<th role="columnheader" scope="col">([^<]+)/g)].slice(1)
  let cell = 0
  fields.table = table.replaceAll('<td>', () =>
    '<td role="cell"><span aria-hidden="true">'+columns[cell++ % columns.length][1]+'</span>')
  const pages = [
    ['home', 'index.html', family, 'Zcash payments for agents and shops'],
    ['agent', '402/index.html', escape(raw.agent), 'Zcash payments for agent owners'],
    ['shop', 'pay/index.html', escape(raw.shop), 'Zcash checkout for shops'],
    ['docs', 'docs/index.html', family, 'Documentation'],
    ['missing', '404.html', family, 'Page not found']
  ]
  rmSync(dist, { recursive: true, force: true })
  cpSync(join(here, 'assets'), join(dist, 'assets'), { recursive: true })
  for (const [id, path, name, subject] of pages) {
    const content = render(id + '.html', fields)
    const sections = [...content.matchAll(/<section id="(\w+)">\s*<h2>([^<]+)<\/h2>/g)]
    const tool = id === 'agent' || id === 'shop'
    const sectionNav = tool ? '<nav aria-label="Sections">' +
      sections.map(([, anchor, title]) => link('#'+anchor, title)).join('') + '</nav>' : ''
    const nav = Object.entries({ agent, shop, docs: 'Docs' })
      .filter(([key]) => id !== key).map(([key, label]) => link(routes[key], label)).join('')
    const status = id === 'home' ? fields.warning : fields.testnet + ' ' + fields.warning
    const html = render('layout.html', {
      ...fields, content, nav, name, subject,
      sectionNav: id === 'agent'
        ? sectionNav + '<details class="menu"><summary>Sections</summary>' + sectionNav + '</details>'
        : sectionNav,
      wordmark: tool ? fields[id] : family,
      footerStatus: id === 'agent'
        ? '<strong>Resources</strong>' + link('#setup', 'Required setup')
        : `<strong>Status</strong>\n        <p>${status}</p>`,
      assets: (path.includes('/') ? '../' : '') + 'assets'
    })
    mkdirSync(dirname(join(dist, path)), { recursive: true })
    writeFileSync(join(dist, path), html + '\n')
  }
}

if (import.meta.main) build()
