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
