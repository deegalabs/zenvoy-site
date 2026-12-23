import { world } from './world.mjs'
// Lane order also defines the three-column summary on the agent page.
export function purchase({ agent, shop, memo }, svg) {
  const lanes = {
    buyer: 'Agent', wallet: agent, store: 'Shop', checkout: shop, network: 'Zcash network'
  }
  const rules = [
    ['Site', 'the site'], ['Address', 'the saved payment address'],
    ['Price', 'the price per request'], ['24-hour limit', 'your 24-hour limit']
  ]
  const ruleText = new Intl.ListFormat('en-GB').format(rules.map(([, description]) => description))
  const demo = 'January demo, being built'
  const stop = 'Stops here. Nothing leaves the wallet.'
  const scenes = [
    ['Ask', [
      [1070, 'request', 'buyer', 'buyer', 'wallet', 'asks', 'get page', `The agent asks ${agent}, its wallet, to buy a page.`],
      [1050, 'request', 'wallet', 'wallet', 'store', 'asks', 'get page', `${agent} asks the shop for the page.`]
    ]],
    ['Charge', [
      [700, 'request', 'checkout', 'store', 'checkout', 'asks', 'issue invoice', `The shop asks ${shop} for an invoice.`],
      [920, 'invoice', 'checkout', 'checkout', 'store', 'answers', 'price and memo', `${shop} returns the price and invoice memo, ${memo}.`],
      [1210, 'price', 'http', 'store', 'wallet', 'answers', '402: pay first', 'The shop replies with the price, payment address and invoice memo.']
    ]],
    ['Check', [
      [2160, 'checks', 'wallet', 'wallet', 'wallet', 'checks', 'your rules', `${agent} checks ${ruleText}.`]
    ]],
    ['Pay', [
      [2330, 'coin', 'network', 'wallet', 'network', 'pays', 'shielded ZEC', `${agent} sends shielded Zcash (ZEC) to the invoice address on the Zcash network.`],
      [520, 'request', 'http', 'wallet', 'store', 'asks', 'paid, get page', `${agent} tells the shop it has paid and asks for the page.`]
    ]],
    ['Deliver', [
      [480, 'request', 'checkout', 'store', 'checkout', 'asks', 'paid?', `The shop asks ${shop} if the invoice is paid.`],
      [840, 'search', 'checkout', 'checkout', 'network', 'asks', 'find payment', `${shop} checks the Zcash network for the payment.`],
      [530, 'stamp', 'checkout', 'checkout', 'store', 'answers', 'yes', `${shop} confirms the payment.`],
      [980, 'page', 'http', 'store', 'wallet', 'answers', 'page', `The shop sends the page to ${agent}.`],
      [960, 'page', 'buyer', 'wallet', 'buyer', 'answers', 'page', `${agent} returns the page to the agent.`],
      [1020, 'confirm', 'bank', 'checkout', 'checkout', 'waits', 'confirmations', `${demo}. After delivery, ${shop} would wait for three Zcash confirmations.`],
      [990, 'token', 'bank', 'checkout', 'bank', 'settles', 'mock dollar', 'In the demo, the shop would receive a mock dollar token.']
    ]]
  ]
  const captions = [
    'The agent asks its wallet to buy a page.',
    'The shop sends back an invoice.',
    'The wallet checks your four rules.',
    'The wallet sends shielded Zcash (ZEC) to the network.',
    'The shop checks the payment and sends the page.'
  ]
  const art = { wallet: ['device', '66 37 508 450'], checkout: ['receipt', '6 36 308 208'] }
  const keys = Object.keys(lanes)
  const heads = actors => Object.entries(actors).map(([key, name]) => {
    const drawing = art[key]
    const icon = drawing ? `<svg viewBox="${drawing[1]}" fill="none"><use href="#${drawing[0]}"/></svg>` : ''
    return `<div class="${key}">${icon}<b>${name}</b></div>`
  }).join('')
  const steps = scenes.flatMap(([name, entries], scene) =>
    entries.map(([ms, cargo, tag, from, to, kind, label, caption]) => ({ name, scene, ms, cargo, tag, from, to, kind, label, caption })))
  const local = ({ from, to }, actors) => from === to || !actors[to]
  const route = `<span class="route" aria-hidden="true"><span class="wire"></span></span>`
  function connection(step, i, actors, path) {
    const { from, to, kind, label } = step
    return `<span class="connection">
        <span class="origin"><span class="number">${i+1}</span>
          <span class="parties">${actors[from]}${local(step, actors) ? '' : ` <i aria-hidden="true"></i><span class="sr">to </span>${actors[to]}`}</span>
          <span class="verb">${kind}</span></span>
        <span class="label-text">${label}</span>${path}
      </span>`
  }

  const lane = ({ from, to }) => {
    const a = keys.indexOf(from), b = keys.indexOf(to)
    return `lane-${Math.min(a,b)}${a>b?' reverse':''}`
  }
  const labels = {
    buyer: ['Agent', 'buys for its owner', 'MCP or SDK'],
    wallet: [svg.agent, "the agent's wallet", 'Rust daemon'],
    store: ['Shop', 'Pay first', 'HTTP 402, x402 v2'],
    checkout: [svg.shop, 'confirms the payment for the shop', 'viewing key, cannot spend'],
    network: ['Zcash network', 'sender and amount stay hidden', 'Zcash Ironwood, Halo 2 proof'],
    bank: ['BNB Chain testnet', 'test dollars for the shop', 'Settlement contract, mock dollar']
  }
  const legend = Object.entries(labels).map(([key, [title, plain, technical]]) =>
    `<dt>${lanes[key] ?? title}</dt><dd>${plain} · ${technical}</dd>`).join('')
  const buttons = scenes.map(([title]) => `<button>${title}</button>`).join('')
  const rows = steps.map(({name,scene,kind,caption,from,to,label,ms,cargo,tag},i) =>
    `<li data-step="${i+1}" data-scene="${scene}" data-kind="${kind}" data-from="${from}" data-to="${to}" data-cargo="${cargo}" data-tag="${tag}" data-ms="${ms}" data-caption="${cargo === 'confirm' ? 'Page received. Three confirmations come next.' : cargo === 'token' ? caption : captions[scene]}">
      <b>${name}</b> <span>${cargo === 'price' ? label + '. ' : ''}${caption}</span></li>`).join('')
  // Show payment at the wallet. The seller never replaces the network as its destination.
  const actors = { buyer: lanes.buyer, wallet: lanes.wallet, store: 'Seller' }
  const stripSteps = steps.filter(({ from, to, kind }) => actors[from] && (actors[to] || kind === 'pays'))
  const stripRows = stripSteps.map((step, i) => {
    const state = local(step, actors)
    return `<li data-kind="${step.kind}" class="${state ? 'wallet-state' : lane(step)}">
      ${connection(step, i, actors, state ? '' : route)}
    </li>`
  }).join('\n')
  return { world: world(labels, rules, demo), legend, stripHeads: heads(actors), stripRows,
    buttons, rows, ruleText, stop }
}
