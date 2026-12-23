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
  const transport = find('.transport')
  const check = steps.findIndex(row => row.dataset.kind === 'checks')
  const paid = steps.findIndex(row => row.dataset.cargo === 'stamp')
  const delivered = steps.findIndex(row => row.dataset.cargo === 'confirm')
  const last = () => toggle.ariaChecked === 'true' ? check : steps.length - 1
  let animations = [], paused = false, camera = 0, cancelStart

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
    const pin = i >= delivered ? 5 : +row.scene
    player.classList.toggle('live', !finished)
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
    all('.world [data-tag]').forEach(tag => tag.classList.toggle('on', tag.dataset.tag === row.tag))
    all('[data-pin]').forEach(marker => marker.classList.toggle('on', +marker.dataset.pin <= pin))
    buttons.forEach((button,index) => {
      button.disabled = index > +steps[last()].dataset.scene
      if (index === +row.scene) button.setAttribute('aria-current', 'step')
      else button.removeAttribute('aria-current')
    })
    const caption = refused ? find('.stop').textContent : complete ? find('.received').textContent : row.caption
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
      for (const [layer,rise] of [['.core',18],['.cover',42]]) {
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
    const frames = points.map(({x,y},i) => {
      if (!i && cargo === 'page' && from === 'store') {
        const scale = svg.classList.contains('phone') ? .67 : .89
        x += scale*40
        y += scale*13
      }
      if (gold) y -= i === points.length-1 ? 23 : 12
      return {transform:`translate(${x}px,${y}px)`,offset:i/(points.length-1)*(gold ? .71 : 1)}
    })
    if (gold) frames.push({transform:frames.at(-1).transform+' translateY(12px) scale(.08)',offset:.9})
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
    animate(find('.viewport'),[{opacity:1},{opacity:1}])
    for (const svg of all('.world')) move(svg,row,animate)
    const target = ({buyer:0,wallet:0,http:55,checkout:151,network:227,bank:280})[row.tag]
    if (i === 0) camera = 0
    const pan = y => ({transform:`translateY(-${y}px)`})
    animate(find('.phone .camera'),[pan(camera),pan(target)],0,.7)
    camera = target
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
    cancelStart = onceVisible(find('.viewport'), () => play())
  }
}
const player = document.querySelector('#purchase')
if (player) purchase(player)

const comparison = document.querySelector('.comparison')
if (comparison) {
  const buttons = comparison.querySelectorAll('button')
  choices(buttons, button => {
    comparison.querySelector('p').textContent = button.dataset.copy
    const off = button.dataset.off.split(' ')
    comparison.querySelectorAll('[data-node],[data-route]').forEach(part => {
      const {node,from,to} = part.dataset
      part.classList.toggle('off', [node,from,to].some(id => off.includes(id)))
    })
  })
  buttons[buttons.length-1].click()
  comparison.hidden = false
  document.querySelector('.matrix').hidden = true
}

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

function isolation(picker) {
  const picture = picker.querySelector('#accounts')
  const targets = picture.querySelectorAll('.daemon li')
  const buttons = picker.querySelectorAll('.attempts button')
  const reset = () => picture.classList.remove('playing')
  picture.addEventListener('animationend', reset)
  reduced.addEventListener('change', reset)

  choices(buttons, (button, index) => {
    targets.forEach((item, i) => item.classList.toggle('target', i === index))
    picture.querySelector('[data-action]').textContent = button.querySelector('b').textContent
    picker.querySelector('[aria-live]').textContent = button.querySelector('span').textContent
    picture.classList.toggle('allowed', button.hasAttribute('data-allowance'))
    reset()
    if (!reduced.matches) {
      void picture.offsetWidth
      picture.classList.add('playing')
    }
  })
}

const picker = document.querySelector('#isolation .picker')
if (picker) isolation(picker)

const viewers = document.querySelector('.viewers')
if (viewers) {
  const buttons = viewers.querySelectorAll('button')
  const rows = document.querySelectorAll('#privacy tbody tr')
  choices(buttons, (button, index) => {
    rows.forEach((row, i) => row.classList.toggle('selected', i + 1 === index))
  })
  viewers.hidden = false
}
