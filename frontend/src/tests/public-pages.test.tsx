import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'

describe('Публичные страницы', () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    await act(async () => root.render(<App />))
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    window.history.replaceState({}, '', '/')
    vi.restoreAllMocks()
  })

  async function navigate(hash: string) {
    await act(async () => {
      window.history.replaceState({}, '', hash)
      window.dispatchEvent(new Event('hashchange'))
    })
  }

  it('переходит из каталога к каждой секции главной и возвращается наверх', async () => {
    const scroll = vi.spyOn(window, 'scrollTo')
    const sectionScroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
    const hashes = [...container.querySelectorAll<HTMLAnchorElement>('.nav a')].map(
      (link) => link.hash,
    )
    for (const hash of hashes.filter((value) => value !== '#catalog')) {
      await navigate('#catalog')
      expect(container.querySelector('.nav a[aria-current=page]')?.getAttribute('href')).toBe(
        '#catalog',
      )
      await navigate(hash)
      expect(container.querySelector('.nav a[aria-current=location]')?.getAttribute('href')).toBe(
        hash,
      )
      expect(sectionScroll.mock.instances.at(-1)).toBe(container.querySelector(hash))
    }
    scroll.mockClear()
    await navigate('#top')
    expect(scroll).toHaveBeenCalledWith(0, 0)
    expect(container.querySelector('h1')?.textContent).toBe(
      'Бронируйте помещения, услуги и заведения',
    )
  })

  it('показывает подсказку только в выбранной карточке и сохраняет место под неё', async () => {
    await navigate('#catalog')
    const cards = container.querySelectorAll('.catalog-card')
    expect(cards.length).toBeGreaterThan(1)
    const notes = container.querySelectorAll('.catalog-card [role=status]')
    expect(notes).toHaveLength(cards.length)
    await act(async () => cards[0].querySelector('button')!.click())
    expect(notes[0].textContent).toBe('Раздел в разработке')
    expect(notes[1].textContent).toBe('')
    expect(cards[0].querySelector('button')?.getAttribute('aria-describedby')).toBe(notes[0].id)
  })

  it('фильтрует демонстрационные заявки независимо в двух карточках', async () => {
    const card = container.querySelector('#bookings .bcard')!
    const all = card.querySelectorAll('li').length
    const buttons = card.querySelectorAll('button')
    await act(async () => buttons[1].click())
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true')
    expect(card.querySelectorAll('li').length).toBeLessThan(all)
    expect(card.querySelector('li')?.textContent).toContain('Подтверждено')
    expect(container.querySelectorAll('.hero .bcard li')).toHaveLength(all)
    await act(async () => buttons[0].click())
    expect(card.querySelectorAll('li')).toHaveLength(all)
  })
})
