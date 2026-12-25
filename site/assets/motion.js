const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const appear = [{opacity:0},{opacity:1}]
const stamp = [{opacity:0,transform:'scale(1.8)'},{opacity:1,transform:'none'}]

// Scenes yield the duration of each phase. The pausable clock also owns
// the rest between runs, when the finished artwork needs no animations.
function loop(root, drawings, scene, still = () => {}) {
  const button = root.querySelector('.transport')
  const visible = new Set()
  const animations = []
  let paused = false, phases
  function run(element, frames, delay, duration, fill = 'backwards', easing = 'ease-in-out') {
    animations.push(element.animate(frames,{delay,duration,fill,easing}))
  }
  function clear() {
    for (const animation of animations) {
      animation.onfinish = null
      animation.cancel()
    }
    animations.length = 0
  }
  function advance() {
    clear()
    phases ??= scene(run)
    const phase = phases.next()
    if (phase.done) phases = null
    run(root, [], 0, phase.done ? 2500 : phase.value)
    animations.at(-1).onfinish = advance
    sync()
  }
  function sync() {
    const playing = visible.size && !document.hidden && !paused && !reduced.matches
    button.ariaLabel = paused ? 'Play' : 'Pause'
    if (playing && !animations.length) return advance()
    for (const animation of animations) {
      if (animation.playState === 'finished') continue
      if (!playing) animation.pause()
      else if (animation.playState === 'paused') animation.play()
    }
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target)
      else visible.delete(entry.target)
    }
    sync()
  })
  drawings.forEach(drawing => observer.observe(drawing))
  button.addEventListener('click', () => {
    paused = !paused
    document.documentElement.classList.toggle('paused',paused)
    sync()
  })
  document.addEventListener('visibilitychange',sync)
  function preference() {
    button.hidden = reduced.matches
    clear()
    phases = null
    still()
    sync()
  }
  reduced.addEventListener('change',preference)
  preference()
}

// Freeze each character's position in the final SVG line. A wider random
// glyph must never push an already deciphered letter or the next line.
function decipher(group) {
  const lines = [...group.querySelectorAll('text')].map(line => [line,line.textContent])
  let frame
  function finish() {
    cancelAnimationFrame(frame)
    for (const [line,original] of lines) {
      line.textContent = original
      line.removeAttribute('x')
    }
  }
  if (!reduced.matches && group.getClientRects().length) {
    for (const [line,original] of lines) {
      const positions = [...original].map((_,i) => line.getStartPositionOfChar(i).x)
      line.setAttribute('x',positions.join(' '))
    }
    const length = lines.reduce((n,[,text]) => n+text.length,0)
    const start = performance.now()
    function update(now) {
      const progress = (now-start)/400
      if (progress >= 1 || reduced.matches) return finish()
      let index = 0
      for (const [line,original] of lines) {
        line.textContent = [...original].map(char =>
          index++ < length*progress || char === ' ' ? char : '01<>/+=?'[Math.floor(Math.random()*8)]).join('')
      }
      frame = requestAnimationFrame(update)
    }
    update(start)
  }
  return finish
}

function technology(player) {
  let pinned, hovered, focused
  const objects = [...player.querySelectorAll('[data-object]')]
  const entries = objects.map(button => {
    const key = button.dataset.object
    const labels = [...player.querySelectorAll('.label-'+key)]
    const nodes = player.querySelectorAll('[data-node='+key+']')
    let revealed = false, resets = []
    button.hidden = false
    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return
      hovered = button
      refresh()
    })
    button.addEventListener('pointerleave', () => {
      hovered = null
      refresh()
    })
    button.addEventListener('focus', () => {
      if (button.matches(':focus-visible')) focused = button
      refresh()
    })
    button.addEventListener('blur', () => {
      focused = null
      refresh()
    })
    return () => {
      button.ariaPressed = String(button === pinned)
      const show = button === pinned || button === hovered || button === focused
      if (show === revealed) return
      revealed = show
      resets.forEach(reset => reset())
      nodes.forEach(node => node.classList.toggle('reveal',show))
      resets = labels.map(label => {
        label.classList.toggle('reveal',show)
        return decipher(label.querySelector(show ? '.technical' : '.plain'))
      })
    }
  })
  function refresh() {
    entries.forEach(update => update())
  }
  function pin(button) {
    pinned = button === pinned ? null : button
    hovered = focused = null
    refresh()
  }
  document.addEventListener('click', event => pin(player.contains(event.target) ? event.target.closest('[data-object]') : null))
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') pin(null)
  })
  player.querySelector('.hint').hidden = false
}

function purchase(player) {
  const find = selector => player.querySelector(selector)
  const all = selector => [...player.querySelectorAll(selector)]
  const steps = all('#steps li').map(row => row.dataset)
  const check = steps.findIndex(row => row.cargo === 'checks')
  const readout = find('.readout')
  let wrong = false

  function show(i, finished = false) {
    const row = steps[i]
    player.classList.toggle('wrong',wrong)
    player.classList.toggle('complete',finished && !wrong)
    player.classList.toggle('checking',i === check)
    player.classList.toggle('confirming',row.cargo === 'confirm')
    const history = steps.slice(0,i+1)
    all('[data-route]').forEach(track => {
      const {from,to} = track.dataset
      track.classList.toggle('on',history.some(d => d.from === from && d.to === to))
    })
    all('[data-node]').forEach(node => {
      const key = node.dataset.node
      const sent = cargo => history.some(d => d.from === key && d.cargo === cargo)
      node.classList.toggle('active',!finished && key === row.to)
      node.classList.toggle('stamped',sent('stamp'))
      node.classList.toggle('delivered',sent('page'))
    })
    readout.textContent = wrong ? find(i === check ? '.refusal span' : '.refusal b').textContent :
      finished ? 'Page received.' : row.caption
  }
  function move(svg, row, animate) {
    const {from,to,cargo} = row
    const pick = selector => svg.querySelector(selector)
    const part = (key,selector) => pick(`[data-node="${key}"] ${selector}`)
    if (cargo === 'checks') {
      const lift = svg.classList.contains('phone') ? 12 : 22
      for (const [layer,rise] of [['.core',lift/2],['.cover',lift]]) {
        animate(part(from,layer), [{transform:'none'}, ...[.2,.8].map(offset =>
          ({offset,transform:`translateY(-${rise}px)`})), {transform:'none'}])
      }
      svg.querySelectorAll('.rule').forEach((rule,n) => animate(rule,appear,.21+n*.155,.11))
    }
    if (cargo === 'coin') {
      animate(part(to,'.door'), [{transform:'none'}, ...[.53,.86].map(offset =>
        ({offset, transform:'rotate(80deg) scale(0)'})), {transform:'none'}], .27,.73)
    }
    if (cargo === 'stamp') animate(part(from,'.paid'),stamp,0,.6)
    if (cargo === 'confirm') {
      svg.querySelectorAll('.confirm circle').forEach((dot,n) => animate(dot,appear,n*.32,.22))
    }
    const piece = pick(`[data-piece="${cargo}"]`)
    if (!piece) return
    const route = pick(`[data-from="${from}"][data-to="${to}"],[data-from="${to}"][data-to="${from}"]`)
    const points = Array.from(route.querySelector('polyline').points)
    if (route.dataset.from !== from) points.reverse()
    const gold = cargo === 'coin'
    // Keep the piece centred on the rail, even across unequal segments.
    const distances = [0]
    for (const [i,p] of points.entries()) {
      if (i) distances.push(distances[i-1] + Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y))
    }
    const frames = points.map(({x,y},i) => ({
      transform:`translate(${x}px,${y}px)`,
      offset:distances[i]/distances.at(-1)*(gold ? .71 : 1)
    }))
    if (gold) frames.push({transform:frames.at(-1).transform+' scale(.08)',offset:.9})
    animate(piece,frames)
    animate(piece,[{opacity:0},{opacity:1,offset:.1},{opacity:1,offset:gold ? .8 : .91},{opacity:0,offset:gold ? .9 : 1}])
  }

  function* phases(run) {
    const last = wrong ? check : steps.length-1
    for (let i = 0; i <= last; i++) {
      show(i)
      const row = steps[i]
      const duration = +row.ms
      function animate(el, frames, delay = 0, length = 1) {
        run(el,frames,delay*duration,length*duration,'both','cubic-bezier(.36,0,.28,1)')
      }
      for (const svg of all('.world')) move(svg,row,animate)
      yield duration
    }
    show(last,true)
    wrong = !wrong
  }
  player.classList.add('ready')
  technology(player)
  loop(player,[find('.stage')],phases,() => {
    wrong = false
    show(steps.length-1,true)
  })
}
const player = document.querySelector('#purchase')
if (player) purchase(player)

const menu = document.querySelector('.menu')
if (menu) {
  menu.addEventListener('click', event => {
    if (event.target.closest('a')) menu.open = false
  })
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      menu.open = false
      menu.querySelector('summary').focus()
    }
  })
}

function travel(svg, piece, routes, delay, duration, run) {
  const points = routes.flatMap((id,i) =>
    Array.from(svg.querySelector(`[data-route="${id}"] .rail`).points).slice(i ? 1 : 0))
  const cargo = svg.querySelector(`[data-piece="${piece}"]`)
  run(cargo,points.map(({x,y}) => ({transform:`translate(${x}px,${y}px)`})),delay,duration)
  run(cargo,[{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.88},{opacity:0}],delay,duration)
}

const sequence = document.querySelector('.sequence')
if (sequence) {
  const floors = sequence.querySelectorAll('.floor')
  loop(document.querySelector('#flow'),floors,function* (run) {
    const [ask,check,pay] = floors
    travel(ask,'request',['request','ask'],0,860,run)
    travel(ask,'answer',['answer'],860,710,run)
    run(ask.querySelector('.reply'),appear,1020,420)
    run(check.querySelector('.cover'),[{transform:'none'},{transform:'translateY(-30px)'},{transform:'none'}],1600,1240)
    check.querySelectorAll('.rule').forEach((rule,n) => run(rule,appear,1600+n*270,240))
    travel(pay,'coin',['pay'],2900,740,run)
    travel(pay,'page',['page','return'],3640,940,run)
    run(pay.querySelector('[data-route=pay] .lit-rail'),appear,2900,340)
    pay.querySelectorAll('.rest').forEach((item,n) => run(item,appear,n ? 4450 : 3570,140))
    yield 4590
  })
  const boundary = document.querySelector('.boundary')
  loop(document.querySelector('#isolation'),[boundary],function* (run) {
    const scale = matchMedia('(width < 44rem)').matches ? 'scaleY(0)' : 'scaleX(0)'
    boundary.querySelectorAll('.attempt').forEach((row,i) => {
      run(row.querySelector('.beam'),[{transform:scale},{transform:'none'}],i*870,560)
      row.querySelectorAll('.block span,.stop-mark,.allowance .asset').forEach(mark =>
        run(mark,appear,i*870+500,260))
    })
    yield 4240
  })
}

const shop = document.querySelector('#sale')
if (shop) {
  const drawings = shop.querySelectorAll('.stage .world,.payout .world')
  loop(shop,drawings,function* (run) {
    const stops = shop.querySelectorAll('.stops li')
    for (const svg of shop.querySelectorAll('.stage svg')) {
      function send(piece, route, delay, duration) {
        travel(svg,piece,[route],delay,duration,run)
        run(svg.querySelector(`[data-route="${route}"] .lit-rail`),appear,delay,180)
        run(svg.querySelector(`[data-rest="${piece}"]`),appear,delay+duration-80,160)
      }
      send('invoice','invoice',0,800)
      send('coin','pay',800,850)
      send('read','find',1650,520)
      run(svg.querySelector('.paid'),stamp,2170,318)
      send('permission','allow',2170,480)
      send('page','page',2650,850)
    }
    stops.forEach((stop,i) => run(stop,[{borderColor:'#373c47'},{borderColor:'#d9eaff'}],[0,1650,2650][i],360))
    let queued
    for (const svg of shop.querySelectorAll('.payout svg')) {
      const marks = [...svg.querySelectorAll('[data-confirm]')]
      for (const mark of marks) run(mark,appear,+mark.dataset.confirm,180)
      const start = +marks.at(-1).dataset.confirm+180
      run(svg.querySelector('.lit-rail'),appear,start,260)
      travel(svg,'token',['settle'],start,730,run)
      queued = start+730
      run(svg.querySelector('[data-rest=token]'),appear,queued,160)
    }
    run(shop.querySelector('.payout strong'),appear,queued,280)
    yield queued+280
  })
}

const viewers = document.querySelector('.viewers')
if (viewers) {
  const live = document.querySelector('#privacy [aria-live]')
  const table = document.querySelector('#privacy table')
  const rows = [...table.tBodies[0].rows]
  const columns = table.tHead.rows[0].cells
  const disclosures = document.querySelectorAll('.disclosures details')
  const buttons = [viewers.querySelector('button'), ...Array.from(disclosures, item => {
    const button = document.createElement('button')
    button.append(item.querySelector('summary span').cloneNode(true))
    button.ariaPressed = 'false'
    viewers.append(button)
    return button
  })]
  buttons.forEach((button,index) => button.addEventListener('click', () => {
    buttons.forEach(item => { item.ariaPressed = String(item === button) })
    rows.forEach((row,i) => row.classList.toggle('selected', i+1 === index))
    disclosures.forEach((item,i) => {
      item.hidden = index !== 0 && i+1 !== index
      item.open = index ? i+1 === index : i === 0
    })
    live.textContent = index ? button.textContent + '. ' + [...rows[index-1].cells].slice(1)
      .map((cell,i) => columns[i+1].textContent + '. ' + cell.textContent).join(' ')
      : 'Showing all viewers.'
  }))
  viewers.hidden = false
  disclosures.forEach((row,i) => {
    row.open = i === 0
    row.addEventListener('toggle', () => {
      if (row.open && row.querySelector('summary') === document.activeElement)
        live.textContent = row.querySelector('summary').textContent + ' expanded.'
    })
  })
}

// Without script the same code stays visible and selectable.
for (const bar of document.querySelectorAll('.docs .code-bar')) {
  const code = bar.nextElementSibling.querySelector('code')
  const button = document.createElement('button')
  button.textContent = 'Copy'
  button.setAttribute('aria-live', 'polite')
  bar.append(button)
  let reset
  button.addEventListener('click', async () => {
    clearTimeout(reset)
    try {
      await navigator.clipboard.writeText(code.textContent)
      button.textContent = 'Copied'
    } catch {
      const selection = window.getSelection()
      selection.selectAllChildren(code)
      button.textContent = 'Selected'
    }
    reset = setTimeout(() => { button.textContent = 'Copy' }, 2500)
  })
}
