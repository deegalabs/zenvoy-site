// One reading order drives the routes, both menus and the links between pages.
const articles = [
  ['', 'Documentation', 'shared', 'M3 10l9-7 9 7v11H3ZM9 21v-7h6v7'],
  ['how-it-works', 'How it works', 'shared', 'M3 7h18l-4-4m4 14H3l4 4'],
  ['visibility', 'Who can see what', 'shared', 'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
  ['terms', 'Terms', 'shared', 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14'],
  ['402/first-payment', 'First payment on testnet', 'agent', 'M4 12h16m-7-7 7 7-7 7'],
  ['402/isolated-install', 'Isolated install', 'agent', 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM9 12l2 2 4-4'],
  ['402/docker', 'Run with Docker', 'agent', 'M2 11h18q2 0 2-2-1 10-11 10-7 0-8-8ZM4 7h4v4H4Zm4 0h4v4H8Zm4 0h4v4h-4ZM8 3h4v4H8Z'],
  ['402/spending-rules', 'Spending rules', 'agent', 'M3 7h5m4 0h9M3 17h9m4 0h5M8 4h4v6H8Zm4 10h4v6h-4Z'],
  ['402/pause', 'Pause and resume', 'agent', 'M5 5v14m5-14v14m5-14 7 7-7 7Z'],
  ['402/api', 'Agent API', 'agent', 'M8 6l-6 6 6 6m8-12 6 6-6 6m-2-15-4 18'],
  ['402/errors', 'Error codes', 'agent', 'M12 3 1 21h22ZM12 10v4m0 3v.2'],
  ['402/agent', 'Use it from an agent', 'agent', 'M3 4h18v16H3ZM7 9l3 3-3 3m6 0h4'],
  ['402/desktop', 'Desktop app', 'agent', 'M2 4h20v13H2Zm10 13v4m-5 0h10'],
  ['pay/sale', 'How a sale works', 'shop', 'M5 11v10h14V11M2 11l3-8h14l3 8ZM9 21v-6h6v6'],
  ['pay/invoice-states', 'Invoice states', 'shop', 'M5 3h14v18l-4-2-3 2-3-2-4 2ZM9 8h6m-6 5h4'],
  ['pay/checkout', 'Simulated checkout', 'shop', 'M2 4h20v16H2ZM2 9h20m-16 5h5'],
  ['pay/contracts', 'Test network contracts', 'shop', 'M12 2 2 7v10l10 5 10-5V7ZM2 7l10 5 10-5m-10 5v10']
]

const plain = html => html.replace(/<[^>]*>/g, '')

export function documentation(fields, features, render) {
  const groups = { shared: 'Shared', agent: fields.agent, shop: fields.shop }
  const stages = { shared: 'Agent pre-alpha · Shop in development', agent: fields.early, shop: fields.stage }
  const pages = articles.filter(([slug]) => features.desktop || slug !== '402/desktop')
    .map(([slug, title, group, icon]) => ({
      slug, title, group, icon, href: fields.docsUrl + (slug ? slug + '/' : '')
    }))
  return pages.map((page, index) => {
    const { slug, title, group } = page
    const menu = pages.map(({href, title, group, icon}, i) => {
      const label = group !== pages[i-1]?.group ? `<strong>${groups[group]}</strong>` : ''
      return `${label}<a href="${href}"${i === index ? ' aria-current="page"' : ''}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icon}"/></svg>${title}</a>`
    }).join('\n')
    const adjacent = (other, rel, label) =>
      `<a rel="${rel}" href="${other.href}"><span>${label}</span>${other.title}</a>`
    const stage = slug === '402/desktop' ? 'Preview · Sample data' : stages[group]
    const article = render('docs/' + (slug || 'start') + '.html', fields)
    const content = render('docs/article.html', {
      menu, title, article,
      source: slug === '402/desktop' ? fields.desktopSource : fields[group + 'Source'] ?? '',
      group: group === 'shared' ? fields.networkStage : groups[group],
      stage: group === 'shared' ? stage : stage + ' · ' + fields.networkStage,
      previous: adjacent(pages.at(index-1), 'prev', 'Previous'),
      next: adjacent(pages[index+1] ?? pages[0], 'next', 'Next')
    })
    // The opening sentence of each guide is also its description in search results.
    const lead = plain(article.match(/<p class="lead">([^]*?)<\/p>/)[1])
    const name = plain(group === 'shared' ? fields.family : groups[group])
    return ['docs', 'docs/' + (slug ? slug + '/' : '') + 'index.html',
      slug ? `${title} · ${name} docs` : `${name} · ${title}`, lead, content]
  })
}
