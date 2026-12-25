// Searches the guides inside the page. The words typed here never leave the browser.
{
  const guides = {{guides}}
  const make = (tag, className, text = '') => {
    const element = document.createElement(tag)
    if (className) element.className = className
    element.textContent = text
    return element
  }
  const aside = document.querySelector('.docs aside')
  const panel = make('div', 'search')
  const label = make('label', '', 'Search')
  const field = make('input')
  field.type = 'search'
  field.id = 'search'
  field.autocomplete = 'off'
  field.spellcheck = false
  label.htmlFor = field.id
  const status = make('p')
  status.setAttribute('role', 'status')
  const list = make('ul')
  panel.append(label, field, status, list)
  aside.prepend(panel)

  // A term matches the start of a word, so "tor" does not find "operator".
  const places = (text, term) => {
    const found = []
    for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + 1)) {
      if (at === 0 || !/[a-z0-9]/.test(text[at - 1]) || !/[a-z0-9]/.test(term[0])) found.push(at)
    }
    return found
  }
  const find = terms => guides.map(guide => {
    const title = guide.title.toLowerCase()
    const text = guide.text.toLowerCase()
    let score = 0
    for (const term of terms) {
      const inTitle = places(title, term).length > 0
      const count = places(text, term).length
      if (!inTitle && !count) return { score: 0 }
      score += (inTitle ? 20 : 0) + Math.min(count, 9)
    }
    return { ...guide, score }
  }).filter(guide => guide.score).sort((a, b) => b.score - a.score).slice(0, 8)

  const excerpt = (text, terms) => {
    const at = places(text.toLowerCase(), terms[0])[0] ?? 0
    const start = at < 30 ? 0 : text.indexOf(' ', at - 30) + 1
    const end = text.length <= start + 90 ? text.length : text.lastIndexOf(' ', start + 90)
    return (start ? '… ' : '') + text.slice(start, Math.max(end, at + 20)) + (end < text.length ? ' …' : '')
  }

  const update = () => {
    const words = field.value.trim()
    const terms = words.toLowerCase().split(/\s+/).filter(Boolean)
    const found = terms.length ? find(terms) : []
    aside.classList.toggle('searching', terms.length > 0)
    status.textContent = !terms.length ? '' : found.length === 0 ? 'Nothing found. Try another word.'
      : found.length === 1 ? '1 page found' : found.length + ' pages found'
    list.replaceChildren(...found.map(guide => {
      const link = make('a')
      link.href = guide.href
      const [, start, ending = ''] = guide.title.match(/^(.*?\S)(402|Pay)?$/)
      const title = make('strong', '', start)
      title.append(make('span', 'gold', ending))
      link.append(title, make('span', '', excerpt(guide.text, terms)))
      const item = make('li')
      item.append(link)
      return item
    }))
  }
  field.addEventListener('input', update)
  field.addEventListener('keydown', event => {
    if (event.key === 'Enter') list.querySelector('a')?.click()
    if (event.key === 'Escape') {
      field.value = ''
      update()
    }
  })
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.target.closest?.('input, textarea, select, [contenteditable]')) return
    event.preventDefault()
    field.focus()
  })
}
