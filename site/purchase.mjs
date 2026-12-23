// Lane order defines the columns, endpoints and participation matrix.
export function purchase({ agent, shop, shopHeading, memo }) {
  const lanes = {
    buyer: 'Agent', wallet: agent, store: 'Shop', checkout: shop, network: 'Zcash network'
  }
  const rules = [
    ['Site', 'the site'], ['Address', 'the saved payment address'],
    ['Price', 'the price per request'], ['24-hour limit', 'your 24-hour limit']
  ]
  const ruleText = new Intl.ListFormat('en-GB').format(rules.map(([, description]) => description))
  const scenes = [
    ['Ask', [
      ['buyer', 'wallet', 'asks', 'get page', `The agent asks ${agent}, its wallet, to buy a page.`],
      ['wallet', 'store', 'asks', 'get page', `${agent} asks the shop for the page.`]
    ]],
    ['Charge', [
      ['store', 'checkout', 'asks', 'issue invoice', `The shop asks ${shop} for an invoice.`],
      ['checkout', 'store', 'answers', 'price and memo', `${shop} returns the price and invoice memo, ${memo}.`],
      ['store', 'wallet', 'answers', '402: pay first', 'The shop replies with the price, payment address and invoice memo.']
    ]],
    ['Check', [
      ['wallet', 'wallet', 'checks', 'your rules', `${agent} checks ${ruleText}.`]
    ]],
    ['Pay', [
      ['wallet', 'network', 'pays', 'shielded ZEC', `${agent} sends ZEC to the invoice address on the Zcash network. The money never passes through the agent.`],
      ['wallet', 'store', 'asks', 'paid, get page', `${agent} tells the shop it has paid and asks for the page.`]
    ]],
    ['Deliver', [
      ['store', 'checkout', 'asks', 'paid?', `The shop asks ${shop} if the invoice is paid.`],
      ['checkout', 'network', 'asks', 'find payment', `${shop} checks the Zcash network for the payment.`],
      ['checkout', 'store', 'answers', 'yes', `${shop} confirms the payment.`],
      ['store', 'wallet', 'answers', 'page', `The shop sends the page to ${agent}.`],
      ['wallet', 'buyer', 'answers', 'page', `${agent} returns the page to the agent.`]
    ]]
  ]
  const art = { wallet: ['device', '66 37 508 450'], checkout: ['receipt', '6 36 308 208'] }
  const keys = Object.keys(lanes)
  const headings = { ...lanes, checkout: shopHeading }
  const heads = actors => Object.entries(actors).map(([key, name]) => {
    const drawing = art[key]
    const icon = drawing ? `<svg viewBox="${drawing[1]}" fill="none"><use href="#${drawing[0]}"/></svg>` : ''
    return `<div class="${key}">${icon}<b>${name}</b></div>`
  }).join('')
  const buttons = scenes.map(([name], i) =>
    `<li><button aria-label="${name}"${i ? '' : ' aria-current="step"'}><span>${i+1}</span><b>${name}</b></button></li>`
  ).join('')
  const ticks = rules.map(([rule]) => `<span><i></i>${rule}</span>`).join('')
  const steps = scenes.flatMap(([name, entries], scene) =>
    entries.map(([from, to, kind, label, caption], index) => ({ name, scene, index, from, to, kind, label, caption })))
  const local = ({ from, to }, actors) => from === to || !actors[to]
  const route = (motion = '') => `<span class="route" aria-hidden="true"><span class="wire"></span>${motion}</span>`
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
  const rows = steps.map((step, i) => {
    const { name, scene, index, kind, caption } = step
    const check = kind === 'checks'
    const path = check ? `<span class="rules">${ticks}</span>
      <span class="stop">Stops here</span>` : route(`<span class="clip"><span class="wire"></span></span>
        <span class="traveller"></span>`)
    return `<li data-step="${i+1}" data-scene="${scene}" data-kind="${kind}" class="${lane(step)}${index?'':' first'}">
      ${index ? '' : `<span class="scene-name">${name}</span>`}
      ${i === 0 ? '<span class="start">Starts here</span>' : ''}
      ${connection(step, i, lanes, path)}
      ${i === steps.length-1 ? '<span class="end">Ends here</span>' : ''}
      <span class="caption">${caption}</span>
    </li>`
  }).join('\n')
  // Show payment at the wallet. The seller never replaces the network as its destination.
  const actors = { buyer: lanes.buyer, wallet: lanes.wallet, store: 'Seller' }
  const stripSteps = steps.filter(({ from, to, kind }) => actors[from] && (actors[to] || kind === 'pays'))
  const stripRows = stripSteps.map((step, i) => {
    const state = local(step, actors)
    return `<li data-kind="${step.kind}" class="${state ? 'wallet-state' : lane(step)}">
      ${connection(step, i, actors, state ? '' : route())}
    </li>`
  }).join('\n')
  const combinations = [
    [`Only ${agent}`, ['checkout']], [`Only ${shop}`, ['buyer','wallet']], ['Both', []]
  ]
  const matrix = combinations.map(([name, off]) =>
    `<tr><th scope="row">${name}</th>${keys.map(key =>
      `<td><span class="dot${off.includes(key) ? '' : ' lit'}"><span class="sr">${off.includes(key) ? 'No' : 'Yes'}</span></span></td>`).join('')}</tr>`
  ).join('')
  return { heads: heads(headings), stripHeads: heads(actors), stripRows,
    buttons, rows, ticks, matrix, ruleText, count: steps.length,
    laneLabels: keys.map(key => `<th scope="col">${headings[key]}</th>`).join('') }
}
