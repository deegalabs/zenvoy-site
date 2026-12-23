import { group, icon, models, track } from './world.mjs'

// The invoice and page take separate paths back from the shop.
// Resting pieces sit on the middle segment of the very same paths.
function drawing(width, height, nodes, routes, captions, details = '') {
  const tracks = [], pieces = []
  for (const [id, from, to, bends, piece, shape] of routes) {
    tracks.push(track(nodes,id,from,to,bends ?? []))
    if (!piece) continue
    const [a,b] = bends ?? [nodes[from],nodes[to]]
    const center = [(a[0]+b[0])/2,(a[1]+b[1])/2]
    pieces.push(group(center,shape,`data-rest="${piece}"`),`<g data-piece="${piece}">${shape}</g>`)
  }
  const labels = captions.map(([x,y,title,cls = '']) =>
    `<text x="${x}" y="${y}" class="${cls}">${title}</text>`).join('')
  return `<svg class="world ${width === 390 ? 'phone' : 'wide'}" viewBox="0 0 ${width} ${height}" fill="none">
    <g class="tracks">${tracks.join('')}</g>${models(nodes)}
    ${pieces.join('')}${details}<g class="captions">${labels}</g></svg>`
}

function scene(shop, phone) {
  const nodes = phone ? {
    buyer:[68,111,.58], store:[322,111,.58], network:[68,301,.6], checkout:[322,301,.62]
  } : {
    buyer:[130,141,1.04], store:[990,141,1.04], network:[416,261,.97], checkout:[704,261,1.04]
  }
  const bends = phone ? [[245,52],[145,52]] : [[745,52],[375,52]]
  const routes = [
    ['invoice','store','buyer',bends,'invoice',icon('receipt',`scale(${phone ? .22 : .35}) translate(-160 -130)`)],
    ['pay','buyer','network',null,'coin',icon('coin',phone ? 'scale(.68)' : '')],
    ['find','network','checkout',null,'read','<circle r="13" fill="#162335" stroke="#e8f6ff" stroke-width="3"/><path d="M9 9l10 10" stroke="#e8f6ff" stroke-width="5"/>'],
    ['allow','checkout','store',null,'permission','<circle r="16" fill="#22344c" stroke="#b9dfff" stroke-width="2"/><path d="M-8 0l6 6 10-12" stroke="#d4ecff" stroke-width="4"/>'],
    ['page','store','buyer',null,'page',icon('page',phone ? 'scale(.7)' : '')]
  ]
  const labels = phone ? [
    [68,32,'Buyer'],[322,32,'Your shop'],[76,382,'Zcash network'],[318,382,shop],
    [195,197,'Buyer pays ZEC,','handoff'],[195,220,'DeegaLabs holds it','handoff']
  ] : [
    [130,276,'Buyer'],[990,276,'Your shop'],[416,377,'Zcash network'],[704,377,shop],
    [157,317,'Buyer pays ZEC,','handoff'],[157,342,'DeegaLabs holds it','handoff']
  ]
  return drawing(...(phone ? [390,400] : [1120,396]),nodes,routes,labels)
}

// Each mark carries its own time on the player clock.
const confirmations = [3560, 3980, 4400]
function payout(phone) {
  const nodes = phone ? {checkout:[50,80,.44],bank:[340,80,.44]} :
    {checkout:[90,76,.73],bank:[1030,76,.73]}
  const [x,y] = nodes.checkout
  const span = nodes.bank[0]-x
  const marks = confirmations.map((ms,i) => {
    const cx = x + span*(.24 + .1*i)
    return group([cx,y],'<circle r="11" fill="#a8d5ff"/><path d="M-5 0l4 4 7-8" stroke="#102033" stroke-width="3"/>',`data-confirm="${ms}"`)
  }).join('')
  const token = '<circle r="19" fill="#acd6ff" stroke="#e4f2ff" stroke-width="2"/><path d="M6-8H-2a4 4 0 0 0 0 8H2a4 4 0 0 1 0 8H-6M0-12V12" stroke="#15253b" stroke-width="3"/>'
  const labels = phone ? [
    [55,132,'DeegaLabs'],[107,36,confirmations.length+' Zcash confirmations'],[272,36,'2.00 tUSDT','amount'],
    [264,132,'demo token, no value','detail'],[195,165,'Shop’s account on BSC testnet']
  ] : [
    [90,168,'DeegaLabs'],[410,43,confirmations.length+' Zcash confirmations'],[728,43,'2.00 tUSDT','amount'],
    [728,129,'demo token, no value','detail'],[1020,168,'Shop’s account'],[1020,194,'BSC testnet','detail']
  ]
  return drawing(phone ? 390 : 1120,phone ? 180 : 205,nodes,
    [['settle','checkout','bank']],labels,marks + group([x+span*.68,y],token,'data-rest="token"') +
    `<g data-piece="token">${token}</g>`)
}

export function sale(shop) {
  return {saleScene:scene(shop,false)+scene(shop,true), payoutScene:payout(false)+payout(true)}
}

// The desktop table and native mobile disclosures share every cell.
export function visibility(source) {
  const columns = [...source.matchAll(/scope="col">([^<]+)/g)].slice(1).map(m => m[1])
  const rows = []
  const table = source.replace(/<th role="rowheader" scope="row">(.*?)<\/th>(.*?)<\/tr>/g, (_,label,cells) => {
    const facts = [...cells.matchAll(/<td>(.*?)<\/td>/g)].map(([,text]) =>
      `<span class="${text.startsWith('Hidden') ? 'hidden-detail' : 'seen'}">${text}</span>`)
    rows.push(`<details open><summary>${label}</summary><dl>` +
      facts.map((fact,i) => `<dt>${columns[i]}</dt><dd>${fact}</dd>`).join('') + '</dl></details>')
    return `<th scope="row">${label}</th>`+facts.map(fact => `<td>${fact}</td>`).join('')+'</tr>'
  })
  return {table,disclosures:rows.join('\n')}
}
