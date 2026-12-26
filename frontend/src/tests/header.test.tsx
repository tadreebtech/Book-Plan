import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Header from '../components/layout/Header'
import { NAV_LINKS } from '../data/navigation'

describe('Мобильная навигация', () => {
  let root: ReturnType<typeof createRoot>
  let container: HTMLDivElement
  let toggle: HTMLButtonElement
  let mobile: MediaQueryList

  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    mobile = window.matchMedia('(max-width: 1180px)')
    vi.spyOn(window, 'matchMedia').mockReturnValue(mobile)
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    await act(async () => root.render(<Header hash="" />))
    toggle = container.querySelector('.menu-toggle')!
    await act(async () => toggle.click())
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    vi.restoreAllMocks()
  })

  function expectClosed() {
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(container.querySelector('#mobile-menu')).toBeNull()
  }

  it('закрывает панель при переходе к широкой навигации', async () => {
    await act(async () => {
      mobile.dispatchEvent(new Event('change'))
    })
    expectClosed()
  })

  it('закрывает по Escape и возвращает фокус кнопке меню', async () => {
    container.querySelector<HTMLAnchorElement>('.mobile-nav a')!.focus()
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })
    expectClosed()
    expect(document.activeElement).toBe(toggle)
  })

  it('оставляет панель при взаимодействии внутри и закрывает по нажатию снаружи', async () => {
    await act(async () => {
      container
        .querySelector('.mobile-nav')!
        .dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    })
    expect(container.querySelector('#mobile-menu')).not.toBeNull()
    await act(async () => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    })
    expectClosed()
  })

  it('показывает все ссылки и отмечает «Каталог» текущей страницей в каталоге', async () => {
    const links = (selector: string) => [...container.querySelectorAll<HTMLAnchorElement>(selector)]
    const all = NAV_LINKS.map(({ href }) => href)
    for (const hash of ['#catalog', '#catalog?category=HOTEL_ROOM', '#my-bookings']) {
      await act(async () => root.render(<Header hash={hash} />))
      for (const selector of ['.nav a', '.mobile-nav a']) {
        expect(links(selector).map((link) => link.hash)).toEqual(all)
        const current = links(selector).filter((link) => link.hasAttribute('aria-current'))
        expect(
          current.map((link) => [link.textContent, link.getAttribute('aria-current')]),
        ).toEqual(hash === '#my-bookings' ? [] : [['Каталог', 'page']])
      }
    }
  })

  it('закрывает меню при переходе по истории', async () => {
    await act(async () => {
      window.dispatchEvent(new Event('hashchange'))
    })
    expectClosed()
  })
})
