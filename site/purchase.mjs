import { world } from './world.mjs'
import { scenes as agentScenes } from './agent.mjs'
export function purchase({ agent, shop, memo, payoutNetwork }, svg) {
  const productNames = {wallet: agent, checkout: shop}
  const rules = [
    ['Site', 'the site'], ['Address', 'the saved payment address'],
    ['Price', 'the price per request'], ['24-hour limit', 'your 24-hour limit']
  ]
  const ruleText = new Intl.ListFormat('en-GB').format(rules.map(([, description]) => description))
  const demo = 'Being built'
  const scenes = [
    ['Ask', [
      [1070, 'request', 'buyer', 'wallet', `The agent asks ${agent}, its wallet, to buy a page.`],
      [1050, 'request', 'wallet', 'store', `${agent} asks the shop for the page.`]
    ]],
    ['Charge', [
      [700, 'request', 'store', 'checkout', `The shop would ask ${shop} for an invoice.`],
      [920, 'invoice', 'checkout', 'store', `${shop} would return the price and invoice memo, ${memo}.`],
      [1210, 'price', 'store', 'wallet', '402: pay first. The shop replies with the price, payment address and invoice memo.']
    ]],
    ['Check', [
      [2160, 'checks', 'wallet', 'wallet', `${agent} checks ${ruleText}.`]
    ]],
    ['Pay', [
      [2330, 'coin', 'wallet', 'network', `${agent} sends shielded Zcash (ZEC) to the invoice address on the Zcash network.`],
      [520, 'request', 'wallet', 'store', `${agent} tells the shop it has paid and asks for the page.`]
    ]],
    ['Deliver', [
      [480, 'request', 'store', 'checkout', `The shop would ask ${shop} if the invoice is paid.`],
      [840, 'search', 'checkout', 'network', `${shop} would check the Zcash network for the payment.`],
      [530, 'stamp', 'checkout', 'store', `${shop} would confirm the payment.`],
      [980, 'page', 'store', 'wallet', `The shop would send the page to ${agent}.`],
      [960, 'page', 'wallet', 'buyer', `${agent} would return the page to the agent.`],
      [1020, 'confirm', 'checkout', 'checkout', `${demo}. After delivery, ${shop} would wait for three Zcash confirmations.`],
      [990, 'token', 'checkout', 'bank', 'In the demo, the shop would receive a mock dollar token.']
    ]]
  ]
  const captions = [
    'The agent asks to buy a page.',
    'The shop would send back an invoice.',
    'The wallet checks your four rules.',
    'The wallet sends shielded Zcash.',
    'The shop would check and send the page.'
  ]
  const labels = {
    buyer: ['Agent', 'buys for its owner', 'MCP or SDK'],
    wallet: [svg.agent, "the agent's wallet", 'Rust daemon'],
    store: ['Shop', 'Pay first', 'HTTP 402, x402 v2'],
    checkout: [svg.shop, 'would confirm the payment for the shop', 'viewing key, cannot spend'],
    network: ['Zcash network', 'sender and amount stay hidden', 'Zcash Ironwood, Halo 2 proof'],
    bank: [payoutNetwork, 'test dollars for the shop', 'Settlement contract, mock dollar']
  }
  const legend = Object.entries(labels).map(([key, [title, plain, technical]]) =>
    `<dt>${productNames[key] ?? title}</dt><dd>${plain} · ${technical}</dd>`).join('')
  const targets = Object.entries(labels).map(([key, [title, plain, technical]]) =>
    `<button data-object="${key}" aria-pressed="false" hidden><span class="sr">${productNames[key] ?? title}. ${plain}. ${technical}</span></button>`).join('')
  const rows = scenes.flatMap(([name, entries], scene) =>
    entries.map(([ms, cargo, from, to, copy]) => {
      const caption = cargo === 'confirm' ? `${demo}. Three confirmations.` :
        cargo === 'token' ? 'The shop would get a mock dollar.' : captions[scene]
      return `<li data-from="${from}" data-to="${to}" data-cargo="${cargo}" data-ms="${ms}" data-caption="${caption}">
        <b>${name}</b> <span>${copy}</span></li>`
    })).join('')
  return { demo, world: world(labels, rules), legend, targets, rows,
    ...agentScenes(svg.agent, rules) }
}
