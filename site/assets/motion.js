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

function syncVisibility() {
  document.documentElement.classList.toggle('suspended', document.hidden)
}
document.addEventListener('visibilitychange', syncVisibility)
syncVisibility()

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

for (const scene of document.querySelectorAll('.timeline')) {
  const replay = scene.querySelector('button')
  let cancel = () => {}
  function reset() {
    cancel()
    scene.classList.remove('animate', 'pending')
    if (replay) replay.hidden = reduced.matches
  }
  reduced.addEventListener('change', reset)
  if (!reduced.matches) {
    if (replay) replay.hidden = false
    scene.classList.add('pending')
    cancel = onceVisible(scene, () => scene.classList.replace('pending', 'animate'))
  }
  replay?.addEventListener('click', () => {
    reset()
    void scene.offsetWidth
    scene.classList.add('animate')
  })
}

function choices(buttons, select) {
  buttons.forEach((button, index) => button.addEventListener('click', () => {
    buttons.forEach(item => { item.ariaPressed = String(item === button) })
    select(button, index)
  }))
}

// All agent scenes are complete in the markup. Backwards fill rewinds
// only the pieces waiting for their turn and leaves no styles behind.
function agentScenes(sequence) {
  const floors = [...sequence.querySelectorAll('.floor')]
  const boundary = document.querySelector('.boundary')
  const menu = document.querySelector('.menu')
  menu.addEventListener('click', event => {
    if (event.target.closest('a')) menu.open = false
  })
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      menu.open = false
      menu.querySelector('summary').focus()
    }
  })
  if (reduced.matches) return

  function animate(element, frames, delay, duration) {
    element.animate(frames, {delay, duration, fill:'backwards', easing:'ease-in-out'})
  }
  const appear = [{opacity:0},{opacity:1}]
  function travel(svg, piece, routes, delay, duration) {
    const points = routes.flatMap((id,i) =>
      Array.from(svg.querySelector(`[data-route="${id}"] .rail`).points).slice(i ? 1 : 0))
    const cargo = svg.querySelector(`[data-piece="${piece}"]`)
    animate(cargo,points.map(({x,y}) => ({transform:`translate(${x}px,${y}px)`})),delay,duration)
    animate(cargo,[{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.88},{opacity:0}],delay,duration)
  }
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

const viewers = document.querySelector('.viewers')
if (viewers) {
  const buttons = viewers.querySelectorAll('button')
  const rows = document.querySelectorAll('#privacy tbody tr')
  choices(buttons, (button, index) => {
    rows.forEach((row, i) => row.classList.toggle('selected', i + 1 === index))
  })
  viewers.hidden = false
}
