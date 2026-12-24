// Anchors, object scale and caption baselines in floor coordinates.
const wide = {
  size: [1280, 488],
  nodes: {
    buyer: [129, 247, .96, 129, 372],
    wallet: [351, 140, 1.2, 351, 284],
    store: [770, 120, .95, 775, 242],
    checkout: [1062, 133, 1.22, 1062, 249],
    network: [581, 331, 1.08, 581, 449],
    bank: [873, 396, .82, 1108, 365]
  },
  bends: { ask: [[555, 33]], charge: [[910, 208]],
    find: [[824, 331]], settle: [[1223, 226], [1223, 319], [1006, 319]] },
  check: [296, 347]
}
const phone = {
  size: [390, 705],
  nodes: {
    buyer: [80, 86, .72, 80, 181],
    wallet: [285, 95, .9, 285, 204],
    store: [78, 303, .74, 81, 399],
    checkout: [291, 310, .84, 281, 408],
    network: [93, 509, .89, 93, 613],
    bank: [294, 521, .8, 294, 613]
  },
  bends: { ask: [[163, 218]], pay: [[177, 159], [177, 421]],
    find: [[202, 360], [191, 428], [169, 469]], settle: [[371, 369], [371, 470]] },
  check: [145, 251]
}

export const icon = (id, transform = '') => `<use href="#${id}" transform="${transform}"/>`
export const group = ([x,y], contents, attrs = '') => `<g transform="translate(${x} ${y})" ${attrs}>${contents}</g>`
function model(key, { interactive, paid }) {
  const shadow = icon('shadow', 'translate(4 54)')
  const stock = interactive ? `<g class="stock">${icon('page','matrix(.8 -.46 0 .91 40 13)')}</g>` : ''
  const stamp = '<g class="paid"><g transform="matrix(.866 -.5 .866 .5 -8 4)"><rect x="-44" y="-19" width="88" height="38" rx="4"/><text y="9">PAID</text></g></g>'
  const glow = interactive ? '<ellipse class="glow" rx="157" ry="118" fill="url(#spot)"/>' : ''
  const pieces = {
    buyer: icon('terminal'),
    wallet: ['bottom','core','cover'].map(id => `<g class="${id}">${icon(id,'scale(.42) translate(-320 -260)')}</g>`).join(''),
    store: icon('kiosk') + stock,
    checkout: icon('receipt','scale(.68) translate(-160 -130)') + (paid ? stamp : ''),
    network: icon('vault') + `<g transform="translate(0 -22)"><g class="door">${icon('lid','translate(0 22)')}</g></g>`,
    bank: icon('account')
  }
  return shadow + glow + pieces[key]
}
export function track(nodes, id, from, to, bends = []) {
  const points = [nodes[from], ...bends, nodes[to]].map(p => p.slice(0,2).join(',')).join(' ')
  const line = cls => `<polyline class="${cls}" points="${points}"/>`
  return `<g data-route="${id}" data-from="${from}" data-to="${to}">${line('groove')}${line('rail')}${line('lit-rail')}</g>`
}
export function models(nodes, options = {}) {
  return Object.entries(nodes).map(([key, [x,y,s]]) =>
    group([x,y], `<g transform="scale(${s})">${model(key,options)}</g>`,`data-node="${key}"`)).join('')
}
const decks = {
  request: ['buyer','wallet'], ask: ['wallet','store'], charge: ['store','checkout'],
  find: ['checkout','network'], settle: ['checkout','bank'], pay: ['wallet','network']
}
export function world(actors, rules) {
  function draw(layout) {
    const {size, nodes, bends, check} = layout
    const narrow = layout === phone
    const tracks = Object.entries(decks).map(([id, [from,to]]) =>
      track(nodes, id, from, to, bends[id])).join('')
    const objects = models(nodes,{interactive:true, paid:true})
    const labels = Object.entries(nodes).map(([key, [,,,x,y]]) => {
      const [title,plain,tech] = actors[key]
      // Use deliberate line breaks on the narrow floor, with the same baseline in both modes.
      function caption(text, mode) {
        const wrap = narrow || key === 'bank' || key === 'checkout'
        const lines = wrap && text.length > 20 ? text.split(/ (?=for the shop|stay hidden|Halo 2 proof|cannot spend|mock dollar)/) : [text]
        return group([0,0], lines.map((line,i) => `<text y="${22+i*(narrow ? 18 : 21)}">${line}</text>`).join(''), `class="${mode}"`)
      }
      return group([x,y], `<text class="object-name">${title}</text>` +
        caption(plain,'plain') + caption(tech,'technical'), `class="label-${key}"`)
    }).join('')
    const coin = icon('coin',narrow ? 'scale(.76)' : '')
    const cargo = {
      request: '<path d="M-16-6L0-15 16-6V5L0 15-16 5Z" fill="url(#ceramic)" stroke="white"/><path d="M-16-6L0 4 16-6M0 4V15" stroke="#657589"/>',
      invoice: icon('receipt','scale(.25) translate(-160 -130)'),
      price: '<rect x="-20" y="-14" width="40" height="28" rx="4" fill="url(#ceramic)" stroke="white"/><path d="M-19-11L0 2 19-11" stroke="#354356" stroke-width="3"/>',
      coin,
      search: '<circle r="17" stroke="#f6faff" stroke-width="3" fill="#202838"/><path d="M12 12l12 12" stroke="white" stroke-width="5"/>',
      page: icon('page'),
      token: '<circle r="21" fill="#acd6ff" stroke="#e4f2ff" stroke-width="3"/><text y="9">$</text>'
    }
    // The still frame keeps the coin on the central segment of its route.
    const [a,b] = bends.pay || [nodes.wallet,nodes.network]
    const still = group([(a[0]+b[0])/2,(a[1]+b[1])/2], coin, 'class="still"')
    const movable = Object.entries(cargo).map(([key,shape]) => {
      const small = narrow && ['search','token'].includes(key)
      return `<g data-piece="${key}">${small ? `<g transform="scale(.68)">${shape}</g>` : shape}</g>`
    }).join('')
    const [[x1,y1],[x2,y2]] = bends.settle
    const confirmations = [1,2,3].map(n => `<circle cx="${x1+(x2-x1)*n/4}" cy="${y1+(y2-y1)*n/4}" r="6"/>`).join('')
    const checks = rules.map(([rule],i) => group([0,i*24],
      `<circle r="8"/><path class="tick" d="M-4 0l3 3 5-6"/><path class="deny" d="M-3-3l6 6m0-6-6 6"/><text x="15" y="5">${rule}</text>`, 'class="rule"')).join('')
    return `<svg aria-hidden="true" fill="none" class="world ${narrow ? 'phone' : 'wide'}" viewBox="0 0 ${size.join(' ')}">
      <g class="tracks">${tracks}</g>${objects}
      <g class="captions">${labels}</g>
      ${group(check,(narrow ? '<rect x="-21" y="-20" width="142" height="112" rx="14" fill="#121922" stroke="#516176"/>' : '') + checks,'class="checks"')}
      <g class="confirm">${confirmations}</g>
      ${still}${movable}
    </svg>`
  }
  return draw(wide) + draw(phone)
}

// Keep the HTML hit areas aligned with the scaled SVG, including at its width cap.
export function targetStyles() {
  function positions({size: [width,height],nodes}) {
    const percent = value => (value*100).toFixed(3)+'%'
    return Object.entries(nodes).map(([key,[x,y,scale]]) =>
      `[data-object="${key}"] { left: ${percent(x/width)}; top: ${percent(y/height)}; width: ${percent(204*scale/width)}; height: ${percent(194*scale/height)}; }`
    ).join('\n')
  }
  return `\n${positions(wide)}\n@media (width < 48rem) {\n${positions(phone)}\n}\n`
}
