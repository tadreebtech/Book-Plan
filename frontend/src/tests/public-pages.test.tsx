import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { response } from './apiFixtures'

describe('Публичные страницы', () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement('div')
    document.body.append(container)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response({ user: null })),
    )
    root = createRoot(container)
    await act(async () => root.render(<App />))
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    window.history.replaceState({}, '', '/')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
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
      'Бронируйте аудитории, столики и номера',
    )
  })

  it('ведёт из каждой категории к поиску после входа', async () => {
    const categories = [...container.querySelectorAll<HTMLAnchorElement>('#categories a')]
    await navigate('#catalog')
    const links = [...container.querySelectorAll<HTMLAnchorElement>('.catalog-card a')]
    expect(links.map((link) => link.hash)).toEqual([
      '#catalog?category=UNIVERSITY_ROOM',
      '#catalog?category=RESTAURANT_TABLE',
      '#catalog?category=HOTEL_ROOM',
    ])
    expect(categories.map((link) => link.hash)).toEqual(links.map((link) => link.hash))
    await navigate(links[1].hash)
    expect(container.querySelector('input[name=password]')).not.toBeNull()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('предлагает войти или зарегистрироваться и не показывает чужие брони гостю', async () => {
    expect(container.querySelector('.header-actions a[href="#login"]')).not.toBeNull()
    expect(container.querySelector('.hero a[href="#register"]')).not.toBeNull()
    expect(container.querySelector('.bcard')).toBeNull()
    await navigate('#my-bookings')
    expect(container.querySelector('h1')?.textContent).toBe('Вход в аккаунт')
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
