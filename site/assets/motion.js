const reduced = matchMedia('(prefers-reduced-motion: reduce)')

// A play opportunity is consumed once, including when a visitor takes control.
function onceVisible(element, start) {
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.intersectionRatio >= 0.6)) {
      observer.disconnect()
      start()
    }
  }, { threshold: 0.6 })
  observer.observe(element)
  return () => observer.disconnect()
}

function syncVisibility() {
  document.documentElement.classList.toggle('suspended', document.hidden)
}
document.addEventListener('visibilitychange', syncVisibility)
syncVisibility()

function purchase(player) {
  const find = selector => player.querySelector(selector)
  const rows = [...player.querySelectorAll('[data-step]')]
  const scenes = [...player.querySelectorAll('.scenes button')]
  const play = find('[data-play]')
  const playLabel = play.textContent
  const previous = find('[data-prev]')
  const next = find('[data-next]')
  const alternative = find('.alternative')
  const expand = find('.expand')
  const check = rows.indexOf(find('[data-kind=checks]'))
  const last = () => player.classList.contains('wrong') ? check : rows.length - 1
  let position = 0
  let until = last()
  let cancel = () => {}

  function show(index, announce = false) {
    position = index
    const row = rows[index]
    const scene = Number(row.dataset.scene)
    const refused = index === check && last() === check
    const caption = refused ? find('.refusal') : row.querySelector('.caption')
    const title = scenes[scene].ariaLabel
    find('[data-title]').textContent = title
    find('[data-position]').textContent = row.dataset.step
    find('[data-caption]').textContent = caption.textContent
    if (announce) find('[aria-live]').textContent = title + '. ' + caption.textContent
    rows.forEach((step, i) => {
      step.classList.toggle('current', i === index)
      step.classList.toggle('future', i > index)
      step.classList.toggle('active-scene', step.dataset.scene === row.dataset.scene)
    })
    scenes.forEach((button, i) => {
      if (i === scene) button.setAttribute('aria-current', 'step')
      else button.removeAttribute('aria-current')
      button.ariaDisabled = String(i > Number(rows[last()].dataset.scene))
    })
    previous.ariaDisabled = String(!position)
    next.ariaDisabled = String(position === last())
    play.textContent = player.classList.contains('playing') ? 'Pause' : position === last() ? 'Replay' : playLabel
  }

  function stop() {
    cancel()
    player.classList.remove('waiting', 'playing', 'paused')
  }

  function run(start, end, announce) {
    stop()
    until = end
    if (!reduced.matches) {
      // Flush the previous animation when replaying the same scene.
      void rows[start].offsetWidth
      player.classList.add('playing')
    }
    show(start, announce)
  }

  // The CSS clock shares the drawing's timings and pause state.
  player.addEventListener('animationend', event => {
    if (event.animationName === 'wait-to-start') run(0, last(), false)
    if (event.animationName !== 'step-time' || event.target !== rows[position]) return
    if (position === until) {
      stop()
      show(position)
    } else show(position + 1)
  })

  play.addEventListener('click', () => {
    if (player.classList.contains('playing') || player.classList.contains('paused')) {
      player.classList.toggle('playing')
      player.classList.toggle('paused')
      show(position)
    } else {
      const restart = position === last() || player.classList.contains('waiting')
      run(restart ? 0 : position + 1, last(), true)
    }
  })
  for (const [button, delta] of [[previous, -1], [next, 1]]) {
    button.addEventListener('click', () => {
      stop()
      show(Math.max(0, Math.min(last(), position + delta)), true)
    })
  }
  scenes.forEach((button, i) => button.addEventListener('click', () => {
    if (button.ariaDisabled === 'true') return
    const matches = rows.filter(row => Number(row.dataset.scene) === i)
    run(rows.indexOf(matches[0]), rows.indexOf(matches.at(-1)), true)
  }))
  alternative.addEventListener('click', () => {
    alternative.ariaPressed = String(player.classList.toggle('wrong'))
    run(check, check, true)
  })
  expand.addEventListener('click', () => {
    stop()
    expand.ariaExpanded = String(player.classList.toggle('expanded'))
    show(position)
  })
  function motionPreference() {
    stop()
    player.classList.toggle('reduced', reduced.matches)
    show(position)
  }
  reduced.addEventListener('change', motionPreference)
  motionPreference()
  player.classList.add('ready')
  find('.controls').hidden = alternative.hidden = expand.hidden = false
  if (!reduced.matches) {
    player.classList.add('waiting')
    cancel = onceVisible(find('.stage'), () => player.classList.add('seen'))
  }
}

const player = document.querySelector('#purchase')
if (player) purchase(player)

for (const scene of document.querySelectorAll('.products article, .timeline')) {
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
