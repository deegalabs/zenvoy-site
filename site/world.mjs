// Coordinates are in floor units. Each object has an anchor, scale and label baseline.
const wide = {
  size: [1280, 450],
  nodes: {
    buyer: [122, 258, .82, 122, 370],
    wallet: [365, 130, 1.12, 365, 259],
    store: [712, 103, .89, 712, 217],
    checkout: [1084, 128, 1.17, 1093, 239],
    network: [641, 307, 1.10, 641, 424],
    bank: [946, 360, .65, 1120, 354]
  },
  bends: { ask: [[535, 32]], charge: [[880, 200]],
    find: [[800, 315]], settle: [[1223, 208], [1223, 240], [1015, 360]] },
  pins: [[217,203],[886,198],[216,119],[508,226],[914,241],[1153,280]],
  http: [566,129], check: [316,310], demo: [1116,401]
}
const phone = {
  size: [390, 670],
  nodes: {
    buyer: [83, 67, .57, 214, 40],
    wallet: [273, 168, .78, 283, 260],
    store: [83, 287, .67, 79, 368],
    checkout: [289, 358, .86, 285, 447],
    network: [101, 462, .84, 105, 555],
    bank: [297, 611, .63, 134, 613]
  },
  bends: { ask: [[112,237]], pay: [[177,224],[177,418]], settle: [[368,412],[368,566]] },
  pins: [[160,108],[156,312],[178,159],[177,365],[200,407],[368,521]],
  http: [90,173], check: [26,145], demo: [151,654]
}

const icon = (id, transform = '') => `<use href="#${id}" transform="${transform}"/>`
const group = ([x,y], contents, attrs = '') => `<g transform="translate(${x} ${y})" ${attrs}>${contents}</g>`
function model(key) {
  const shadow = icon('shadow', 'translate(4 54)')
  const pieces = {
    buyer: icon('terminal'),
    wallet: ['bottom','core','cover'].map(id => `<g class="${id}">${icon(id,'scale(.42) translate(-320 -260)')}</g>`).join(''),
    store: icon('kiosk') + `<g class="stock">${icon('page','matrix(.8 -.46 0 .91 40 13)')}</g>`,
    checkout: icon('receipt','scale(.68) translate(-160 -130)') +
      '<g class="paid"><g transform="matrix(.866 -.5 .866 .5 -8 4)"><rect x="-44" y="-19" width="88" height="38" rx="4"/><text y="9">PAID</text></g></g>',
    network: icon('vault') + `<g transform="translate(0 -22)"><g class="door">${icon('lid','translate(0 22)')}</g></g>`,
    bank: icon('account')
  }
  return shadow + pieces[key]
}
const decks = {
  request: ['buyer','wallet'], ask: ['wallet','store'], charge: ['store','checkout'],
  pay: ['wallet','network'], find: ['checkout','network'], settle: ['checkout','bank']
}
export function world(actors, rules, demo, price) {
  function draw(layout, mini = false) {
    const {size, nodes, bends, pins, http, check} = layout
    const narrow = layout === phone
    const tracks = Object.entries(decks).map(([id, [from,to]]) => {
      const points = [nodes[from], ...bends[id] || [], nodes[to]].map(p => p.slice(0,2).join(',')).join(' ')
      const line = cls => `<polyline class="${cls}" points="${points}"/>`
      return `<g data-route="${id}" data-from="${from}" data-to="${to}">${line('groove')}${line('rail')}${line('lit-rail')}</g>`
    }).join('')
    const objects = Object.entries(nodes).map(([key, [x,y,s]]) =>
      group([x,y], `<g transform="scale(${s})">${model(key)}</g>`,`data-node="${key}"`)).join('')
    const labels = Object.entries(nodes).map(([key, [,,,x,y]]) => {
      const [title,tech] = actors[key]
      const tag = narrow && key === 'checkout' ? tech.replace(', ', ',</text><text y="34">') :
        narrow && key === 'network' ? tech.replace(', ', ',</text><text y="34">') : tech
      return group([x,y], `<text class="object-name">${title}</text>` +
        (tech ? `<g data-tag="${key}"><text y="18">${tag}</text></g>` : ''), `class="label-${key}"`)
    }).join('')
    const cargo = {
      request: '<path d="M-16-6L0-15 16-6V5L0 15-16 5Z" fill="url(#ceramic)" stroke="white"/><path d="M-16-6L0 4 16-6M0 4V15" stroke="#657589"/>',
      invoice: icon('receipt','scale(.25) translate(-160 -130)'),
      price: `<rect x="-68" y="-16" width="136" height="32" rx="6" fill="#f5f7fe"/><text y="5">${price}</text>`,
      coin: icon('coin'),
      search: '<circle r="17" stroke="#f6faff" stroke-width="3" fill="#202838"/><path d="M12 12l12 12" stroke="white" stroke-width="5"/>',
      page: icon('page'),
      token: '<circle r="21" fill="#acd6ff" stroke="#e4f2ff" stroke-width="3"/><text y="9">$</text>'
    }
    const movable = Object.entries(cargo).map(([key,shape]) => `<g data-piece="${key}">${shape}</g>`).join('')
    const markers = pins.map((p,i) => group(p, `<circle r="12"/><text y="4.5">${i+1}</text>`, `class="pin" data-pin="${i}"`)).join('')
    const notes = (narrow ? [[80,170], [107,224], [127,163], [233,524], [276,492], [285,553]] :
      [[212,177], [897,161], [210,92], [489,273], [849,242], [1197,310]])
      .map((p,i) => group(p, `<text>${['Request','Invoice','Rules','Zcash (ZEC)','Verify','Mock dollar'][i]}</text>`, `class="note-${i}"`)).join('')
    const checks = rules.map(([rule],i) => group(narrow ? [0,i*22] : [0,i*24],
      `<circle r="8"/><path class="tick" d="M-4 0l3 3 5-6"/><path class="deny" d="M-3-3l6 6m0-6-6 6"/><text x="15" y="5">${rule}</text>`, 'class="rule"')).join('')
    return `<svg aria-hidden="true" fill="none" class="world ${mini ? 'mini' : narrow ? 'phone' : 'wide'}" viewBox="0 0 ${size.join(' ')}">
      <g class="camera"><g class="tracks">${tracks}</g>${objects}
      ${mini ? '' : `<g class="captions">${labels}
        ${group(http,'<text>HTTP 402, x402 v2</text>', 'data-tag="http"')}
        <g class="notes">${notes}</g>
        ${group(layout.demo,`<text>${demo}</text>`, 'class="demo"')}
        ${group(narrow ? [78,161] : [122,410],'<text>Page received</text>', 'class="received"')}
      </g>${markers}${group(check,checks,'class="checks"')}
      ${group(narrow ? [274,521] : [1040,304],[-24,0,24].map(x => `<circle cx="${x}" r="7"/>`).join(''),'class="confirm"')}
      ${movable}`}
      </g></svg>`
  }
  return { world: draw(wide) + draw(phone), mini: draw(wide,true) }
}
