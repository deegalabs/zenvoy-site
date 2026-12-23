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

export function names(settings) {
  const expand = value => value.replaceAll('{family}', () => settings.family)
  return { family: settings.family, agent: expand(settings.agentName), shop: expand(settings.shopName) }
}

export function build(settings = config) {
  const raw = names(settings)
  const { family, agent, shop } = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, escape(value)]))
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
    shopHeading: shop.replace(/ (Pay)$/, ' <span class="gold">$1</span>'),
    family, agent, shop, homeUrl: routes.home, agentUrl: routes.agent, shopUrl: routes.shop, docsUrl: routes.docs,
    mark: template('mark.svg'), device: template('device.svg'), receipt: template('receipt.svg'),
    checkout: checkoutUrl ? `<a class="button" href="${escape(checkoutUrl)}">See the demo checkout</a>` : '',
    robots: settings.noindex === false ? '' : '<meta name="robots" content="noindex">',
    agentAudience: 'For agent owners',
    shopAudience: 'For shops',
    definition: 'An agent is an AI program that shops for you.',
    refunds: 'There are no refunds.',
    testnet: 'Testnet only.',
    worth: 'The token has no value.',
    comparisonTitle: 'Alone or together',
    sellers: `So far, ${agent} has paid only test sellers run by the project.`,
    deployed: `The ${contracts.map(([name]) => name.toLowerCase()).join(' and the ')} are on BSC testnet.`,
    memo: 'a short note sent with the payment',
    privacyTitle: 'Who sees what',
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
    shield: 'A shielded payment hides the buyer’s address, amount and memo from public view.',
    identity: 'The shielded payment hides the buyer’s Zcash address and balance.',
    match: 'Anyone with the invoice key, the ID the contract stores for that invoice, could find the exact payout.',
    contracts: contracts.map(([label, address]) => link('https://testnet.bscscan.com/address/'+address,
      label+' ↗<code>'+address+'</code>')).join('\n'),
    steps: ['M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4',
      'M4 7h4m4 0h8M4 17h8m4 0h4M8 5h4v4H8zm4 10h4v4h-4z',
      'M5 6h14L5 18h14M12 3v3m0 12v3']
  }
  Object.assign(fields, purchase(fields))
  // Repeat the column headings visually when each row stacks on mobile.
  const table = render('visibility.html', fields)
  const columns = [...table.matchAll(/<th role="columnheader" scope="col">([^<]+)/g)].slice(1)
  let cell = 0
  fields.table = table.replaceAll('<td>', () =>
    '<td role="cell"><span aria-hidden="true">'+columns[cell++ % columns.length][1]+'</span>')
  const pages = [
    ['home', 'index.html', family, 'Zcash payments for agents and shops'],
    ['agent', '402/index.html', agent, 'Zcash payments for agent owners'],
    ['shop', 'pay/index.html', shop, 'Zcash checkout for shops'],
    ['docs', 'docs/index.html', family, 'Documentation'],
    ['missing', '404.html', family, 'Page not found']
  ]
  rmSync(dist, { recursive: true, force: true })
  cpSync(join(here, 'assets'), join(dist, 'assets'), { recursive: true })
  for (const [id, path, name, subject] of pages) {
    let content = render(id + '.html', fields)
    let index = 0
    content = content.replaceAll('<li class="step">', () =>
      '<li class="step">' + render('icon.html', { path: fields.steps[index++] }))
    const sections = [...content.matchAll(/<section id="(\w+)">\s*<h2>([^<]+)<\/h2>/g)]
    const tool = id === 'agent' || id === 'shop'
    const sectionNav = tool ? '<nav aria-label="Sections">' +
      sections.map(([, anchor, title]) => link('#'+anchor, title)).join('') + '</nav>' : ''
    const nav = Object.entries({ agent, shop, docs: 'Docs' })
      .filter(([key]) => id !== key).map(([key, label]) => link(routes[key], label)).join('')
    const html = render('layout.html', {
      ...fields, content, sectionNav, nav, name, subject,
      wordmark: id === 'shop' ? fields.shopHeading : name,
      assets: (path.includes('/') ? '../' : '') + 'assets'
    })
    mkdirSync(dirname(join(dist, path)), { recursive: true })
    writeFileSync(join(dist, path), html + '\n')
  }
}

if (import.meta.main) build()
