const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// A play opportunity is consumed once, including when a visitor takes control.
function onceVisible(element, start) {
  const threshold = Math.min(1 / 3, innerHeight / (3 * element.getBoundingClientRect().height))
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.intersectionRatio >= threshold)) {
      observer.disconnect()
      start()
    }
  }, { threshold })
  observer.observe(element)
  return () => observer.disconnect()
}

// One row owns the clock. Cancelling that clock also cancels its completion handler.
function purchase(player) {
  const find = selector => player.querySelector(selector)
  const all = selector => [...player.querySelectorAll(selector)]
  const steps = all('#steps li')
  const buttons = all('.beats button')
  const toggle = find('.alternative')
  const technical = find('.switches .technical')
  const transport = find('.transport')
  const check = steps.findIndex(row => row.dataset.kind === 'checks')
  const paid = steps.findIndex(row => row.dataset.cargo === 'stamp')
  const delivered = steps.findIndex(row => row.dataset.cargo === 'confirm')
  const last = () => toggle.ariaChecked === 'true' ? check : steps.length - 1
  let animations = [], paused = false, cancelStart

  function clear() {
    cancelStart?.()
    for (const a of animations) {
      a.onfinish = null
      a.cancel()
    }
    animations = []
  }
  function sync() {
    for (const a of animations) {
      if (paused || document.hidden) a.pause()
      else a.play()
    }
    transport.ariaLabel = animations.length ? paused ? 'Resume' : 'Pause' : 'Replay'
  }
  function show(i, finished = false) {
    const row = steps[i].dataset
    const refused = i === check && i === last()
    const complete = finished && i === steps.length - 1
    player.classList.toggle('complete', complete)
    player.classList.toggle('checking', i === check)
    player.classList.toggle('stamped', i >= paid)
    player.classList.toggle('delivered', i >= delivered)
    player.classList.toggle('sending', row.cargo === 'token')
    player.classList.toggle('lifting', row.cargo === 'page')
    all('[data-route]').forEach(track => {
      const {from,to} = track.dataset
      const lit = steps.slice(0,i + 1).some(({dataset:d}) => d.from === from && d.to === to)
      track.classList.toggle('on', lit)
    })
    all('[data-node]').forEach(node => node.classList.toggle('active', !finished && node.dataset.node === row.to))
    buttons.forEach((button,index) => {
      button.disabled = index > +steps[last()].dataset.scene
      if (index === +row.scene) button.setAttribute('aria-current', 'step')
      else button.removeAttribute('aria-current')
    })
    const caption = refused ? find('.stop').textContent : complete ? 'Page received.' : row.caption
    if (find('.readout span').textContent !== caption) {
      find('.readout strong').textContent = steps[i].querySelector('b').textContent
      find('.readout span').textContent = caption
    }
    if (reduced.matches && document.activeElement === transport) buttons[+row.scene].focus()
    transport.hidden = reduced.matches
  }

  function move(svg, row, animate) {
    const {from,to,cargo} = row
    const pick = selector => svg.querySelector(selector)
    const fade = [{opacity:0},{opacity:1}]
    if (cargo === 'checks') {
      const lift = svg.classList.contains('phone') ? 12 : 22
      for (const [layer,rise] of [['.core',lift/2],['.cover',lift]]) {
        animate(pick(layer), [{transform:'none'}, ...[.2,.8].map(offset =>
          ({offset,transform:`translateY(-${rise}px)`})), {transform:'none'}])
      }
      svg.querySelectorAll('.rule').forEach((rule,n) => animate(rule,fade,.21+n*.155,.11))
    }
    if (cargo === 'coin') {
      animate(pick('.door'), [{transform:'none'}, ...[.53,.86].map(offset =>
        ({offset, transform:'rotate(80deg) scale(0)'})), {transform:'none'}], .27,.73)
    }
    if (cargo === 'stamp') animate(pick('.paid'),[
      {opacity:0,transform:'scale(1.8)'},{opacity:1,transform:'none'}],0,.6)
    if (cargo === 'confirm') {
      svg.querySelectorAll('.confirm circle').forEach((dot,n) => animate(dot,fade,n*.32,.22))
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

  function play(i = 0, until = last()) {
    clear()
    paused = false
    if (reduced.matches) {
      show(until,true)
      return
    }
    show(i)
    const row = steps[i].dataset
    const duration = +row.ms
    function animate(el, frames, delay = 0, length = 1) {
      animations.push(el.animate(frames,{delay:delay*duration,duration:length*duration,
        fill:'both',easing:'cubic-bezier(.36,0,.28,1)'}))
    }
    animate(find('.stage'),[{opacity:1},{opacity:1}])
    for (const svg of all('.world')) move(svg,row,animate)
    animations[0].onfinish = () => {
      if (i < until) play(i+1,until)
      else {
        clear()
        show(i,true)
        sync()
      }
    }
    sync()
  }
  technical.addEventListener('click', () => {
    technical.ariaChecked = String(player.classList.toggle('detailed'))
  })
  document.querySelector('.watch').addEventListener('click', () => play())
  transport.addEventListener('click', () => {
    if (transport.disabled || reduced.matches) return
    if (!animations.length) return play()
    paused = !paused
    sync()
  })
  buttons.forEach((button,n) => button.addEventListener('click', () => {
    const matches = row => +row.dataset.scene === n
    play(steps.findIndex(matches),steps.findLastIndex(matches))
  }))
  toggle.addEventListener('click', () => {
    const wrong = player.classList.toggle('wrong')
    toggle.ariaChecked = String(wrong)
    steps.forEach((row,i) => row.hidden = i > last())
    play()
  })
  document.addEventListener('visibilitychange',sync)
  reduced.addEventListener('change', () => {
    clear()
    show(last(),true)
    sync()
  })
  player.classList.add('ready')
  find('.controls').hidden = false
  if (reduced.matches) show(last(),true)
  else {
    show(0)
    cancelStart = onceVisible(find('.stage'), () => play())
  }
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

function animate(element, frames, delay, duration) {
  return element.animate(frames, {delay, duration, fill:'backwards', easing:'ease-in-out'})
}
const appear = [{opacity:0},{opacity:1}]
function travel(svg, piece, routes, delay, duration, run = animate) {
  const points = routes.flatMap((id,i) =>
    Array.from(svg.querySelector(`[data-route="${id}"] .rail`).points).slice(i ? 1 : 0))
  const cargo = svg.querySelector(`[data-piece="${piece}"]`)
  run(cargo,points.map(({x,y}) => ({transform:`translate(${x}px,${y}px)`})),delay,duration)
  run(cargo,[{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.88},{opacity:0}],delay,duration)
}

// All agent scenes are complete in the markup. Backwards fill rewinds
// only the pieces waiting for their turn and leaves no styles behind.
function agentScenes(sequence) {
  const floors = [...sequence.querySelectorAll('.floor')]
  const boundary = document.querySelector('.boundary')
  if (reduced.matches) return

  function play(floor, i, start = 0) {
    const find = selector => floor.querySelector(selector)
    if (i === 0) {
      travel(floor,'request',['request','ask'],start,860)
      travel(floor,'answer',['answer'],start+860,710)
      animate(find('.reply'),appear,start+1020,420)
    } else if (i === 1) {
      animate(find('.cover'),[{transform:'none'},{transform:'translateY(-30px)'},{transform:'none'}],start,1240)
      floor.querySelectorAll('.rule').forEach((rule,n) => animate(rule,appear,start+n*270,240))
    } else {
      travel(floor,'coin',['pay'],start,740)
      travel(floor,'page',['page','return'],start+740,940)
      animate(find('[data-route=pay] .lit-rail'),appear,start,340)
      floor.querySelectorAll('.rest').forEach((item,n) => animate(item,appear,start+(n ? 1550 : 670),140))
    }
  }
  function watch(element, start) {
    const cancel = onceVisible(element, start)
    reduced.addEventListener('change', () => {
      cancel()
      for (const animation of element.getAnimations({subtree:true})) animation.cancel()
    }, {once:true})
  }
  if (matchMedia('(width < 48rem)').matches) {
    floors.forEach((floor,i) => watch(floor, () => play(floor,i)))
  } else {
    watch(sequence, () => floors.forEach((floor,i) => play(floor,i,[0,1600,2900][i])))
  }
  watch(boundary, () => {
    boundary.querySelectorAll('.attempt').forEach((row,i) => {
      const vertical = matchMedia('(width < 44rem)').matches
      const scale = vertical ? 'scaleY(0)' : 'scaleX(0)'
      animate(row.querySelector('.beam'),[{transform:scale},{transform:'none'}],i*870,560)
      row.querySelectorAll('.block span,.stop-mark,.allowance .asset').forEach(mark =>
        animate(mark,appear,i*870+500,260))
    })
  })
}

const sequence = document.querySelector('.sequence')
if (sequence) agentScenes(sequence)

// The sale and the later payout share a transport. Only the illustration
// rewinds. Text stays readable at every point, even while paused.
function sale(scene) {
  const button = scene.querySelector('.transport')
  const stage = scene.querySelector('.stage')
  let animations = [], paused = false, cancelStart
  function sync() {
    button.ariaLabel = animations.length ? paused ? 'Resume' : 'Pause' : 'Replay'
    for (const animation of animations) {
      // Resuming a finished animation would send that piece a second time.
      if (animation.playState === 'finished') continue
      if (paused || document.hidden) animation.pause()
      else if (animation.playState === 'paused') animation.play()
    }
  }
  function finish() {
    cancelStart?.()
    for (const animation of animations) {
      animation.onfinish = null
      animation.cancel()
    }
    animations = []
    paused = false
    sync()
    // Keep the same focusable element when the OS preference changes.
    button.setAttribute('aria-disabled', String(reduced.matches))
  }
  function play() {
    if (reduced.matches || button.disabled) return
    finish()
    const run = (...args) => animations.push(animate(...args))
    const stops = scene.querySelectorAll('.stops li')
    for (const svg of stage.querySelectorAll('svg')) {
      function send(piece, route, delay, duration) {
        travel(svg,piece,[route],delay,duration,run)
        run(svg.querySelector(`[data-route="${route}"] .lit-rail`),appear,delay,180)
        run(svg.querySelector(`[data-rest="${piece}"]`),appear,delay+duration-80,160)
      }
      send('invoice','invoice',0,800)
      send('coin','pay',800,850)
      send('read','find',1650,520)
      send('permission','allow',2170,480)
      send('page','page',2650,850)
    }
    stops.forEach((stop,i) => run(stop,[{borderColor:'#373c47'},{borderColor:'#d9eaff'}],[0,1650,2650][i],360))
    let queued
    for (const svg of scene.querySelectorAll('.payout svg')) {
      const marks = [...svg.querySelectorAll('[data-confirm]')]
      for (const mark of marks) run(mark,appear,+mark.dataset.confirm,180)
      const start = +marks.at(-1).dataset.confirm+180
      run(svg.querySelector('.lit-rail'),appear,start,260)
      travel(svg,'token',['settle'],start,730,run)
      queued = start+730
      run(svg.querySelector('[data-rest=token]'),appear,queued,160)
    }
    run(scene.querySelector('.payout strong'),appear,queued,280)
    animations.at(-1).onfinish = finish
    sync()
  }
  button.addEventListener('click', () => {
    if (button.disabled || button.ariaDisabled === 'true') return
    if (!animations.length) return play()
    paused = !paused
    sync()
  })
  document.addEventListener('visibilitychange',sync)
  reduced.addEventListener('change',finish)
  button.hidden = false
  if (reduced.matches) finish()
  else cancelStart = onceVisible(stage,play)
}

const shop = document.querySelector('#sale')
if (shop) sale(shop)

const viewers = document.querySelector('.viewers')
if (viewers) {
  const live = document.querySelector('#privacy [aria-live]')
  const table = document.querySelector('#privacy table')
  const rows = [...table.tBodies[0].rows]
  const columns = table.tHead.rows[0].cells
  const buttons = [viewers, ...rows.map(row => {
    const heading = row.querySelector('th')
    const button = document.createElement('button')
    button.append(...heading.childNodes)
    button.ariaPressed = 'false'
    heading.append(button)
    return button
  })]
  buttons.forEach((button,index) => button.addEventListener('click', () => {
    if (button.disabled || button.ariaDisabled === 'true') return
    buttons.forEach(item => { item.ariaPressed = String(item === button) })
    rows.forEach((row,i) => row.classList.toggle('selected', i+1 === index))
    live.textContent = index ? button.textContent + '. ' + [...rows[index-1].cells].slice(1)
      .map((cell,i) => columns[i+1].textContent + '. ' + cell.textContent).join(' ')
      : 'Showing all viewers.'
  }))
  viewers.hidden = false
  document.querySelectorAll('.disclosures details').forEach((row,i) => {
    row.open = i === 0
    row.addEventListener('toggle', () => {
      if (row.open) live.textContent = row.querySelector('summary').textContent + ' expanded.'
    })
  })
}
