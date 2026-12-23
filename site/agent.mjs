import { group, icon, models, track } from './world.mjs'

// Captions stay in floor coordinates. Moving pieces use the very same
// polyline points as the lit rail, including the return trip.
function scene(description, nodes, routes, labels, details = '') {
  const tracks = routes.map(([id,from,to,bends]) => {
    const line = track(nodes,id,from,to,bends)
    // A stationary page and coin occupy the other two midpoints.
    if (id === 'pay' || id === 'return') return line
    const [x,y] = nodes[from]
    const [tx,ty] = bends?.[0] ?? nodes[to]
    const angle = Math.atan2(ty-y,tx-x)*180/Math.PI
    return line + group([(x+tx)/2,(y+ty)/2],
      `<path transform="rotate(${angle})" d="M-3-5L3 0-3 5" stroke="${id === 'answer' ? '#abd5ff' : '#fff'}" stroke-width="3"/>`)
  }).join('')
  const captions = labels.map(([x,y,text]) => `<text x="${x}" y="${y}">${text}</text>`).join('')
  return `<div class="floor"><svg class="world" viewBox="0 0 320 244" fill="none" role="img" aria-label="${description}">
    <g class="tracks">${tracks}</g>${models(nodes)}
    <g class="captions">${captions}</g>${details}
  </svg></div>`
}

export function scenes(agent, rules) {
  const ask = { buyer:[52,146,.47], wallet:[157,81,.53], store:[267,146,.47] }
  const requestScene = scene('The agent requests a page through the daemon. The seller replies 402: pay first.',
    ask, [['request','buyer','wallet'], ['ask','wallet','store'], ['answer','store','wallet',[[157,160]]]],
    [[52,214,'Agent'],[157,24,agent],[267,214,'Seller']],
    `<g class="reply"><text x="157" y="186">402: pay first</text></g>
     <g data-piece="request"><circle r="7" fill="#fff"/></g>
     <g data-piece="answer"><rect x="-12" y="-8" width="24" height="16" rx="2" fill="url(#ceramic)"/>
       <path d="M-11-6L0 1 11-6" stroke="#354356" stroke-width="2"/></g>`)

  const ticks = rules.map(([label],i) => group([184,64+i*36],
    `<circle r="10"/><path class="tick" d="M-5 0l4 4 6-8"/><text x="17" y="6">${label}</text>`, 'class="rule"')).join('')
  const rulesScene = scene('Checks the site, saved payment address, price per request and 24-hour limit.',
    {wallet:[86,118,.8]}, [], [], ticks)

  const paid = { buyer:[46,87,.41], wallet:[151,84,.45], store:[274,87,.41], network:[235,175,.45] }
  const midpoint = (a,b,shape) => group([(a[0]+b[0])/2,(a[1]+b[1])/2],shape,'class="rest"')
  const paymentScene = scene('ZEC goes to the Zcash network. The seller returns the page through the daemon to the agent.',
    paid, [['pay','wallet','network'], ['page','store','wallet'], ['return','wallet','buyer']],
    [[46,29,'Agent'],[151,29,agent],[274,29,'Seller'],[235,234,'Zcash network']],
    midpoint(paid.wallet,paid.network,icon('coin','scale(.56)')) +
    midpoint(paid.wallet,paid.buyer,icon('page','scale(.6)')) +
    `<g data-piece="coin">${icon('coin','scale(.56)')}</g>
     <g data-piece="page">${icon('page','scale(.6)')}</g>`)
  return { requestScene, rulesScene, paymentScene }
}

export function account() {
  const asset = shape => `<svg viewBox="-110 -114 220 220" fill="none" aria-hidden="true">
    ${icon('shadow','translate(0 50)')}${shape}</svg>`
  const plate = path => asset(icon('base','translate(0 26)') +
    `<g transform="matrix(.9 -.42 0 1 -47 -42)">
      <rect width="112" height="98" rx="12" fill="url(#steel)" stroke="#c3d0e3" stroke-width="3"/>
      <rect x="6" y="6" width="100" height="86" rx="9" fill="url(#glass)"/>
      <path d="${path}" stroke="url(#ceramic)" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>
    </g>`)
  return {
    blocked: '<div class="block"><i class="beam"></i><span>blocked</span><i class="stop-mark"></i></div>',
    keyIcon: plate('M52 45a15 15 0 1 1-30 0 15 15 0 0 1 30 0H89v15m-16-15v11'),
    limitsIcon: plate('M24 32h64M24 66h64M43 22v20m27 14v20'),
    recordIcon: asset(icon('account')),
    addressIcon: plate('M23 27h66v46H23zM23 27l33 28 33-28'),
    zecIcon: asset(icon('coin','scale(2.4)'))
  }
}
