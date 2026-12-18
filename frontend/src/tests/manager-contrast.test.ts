import { afterAll, beforeAll, expect, it } from 'vitest'
import bookings from '../features/manager/bookings/bookings.css?inline'
import calendar from '../features/manager/calendar/calendar.css?inline'
import manager from '../features/manager/manager-base.css?inline'
import resources from '../features/manager/resource-list.css?inline'
import tokens from '../styles/tokens.css?inline'

// Vitest не вставляет CSS приложения в DOM. Проверяем цвета из настоящих стилей.
const style = document.createElement('style')
const container = document.createElement('div')
beforeAll(() => {
  style.textContent = [tokens, manager, resources, bookings, calendar].join('\n')
  document.head.append(style)
  container.innerHTML = `
    <button class="manager-button"></button>
    <button class="manager-button booking-cancel"></button>
    <span class="resource-status" data-status="active"></span>
    <span class="resource-status" data-status="hidden"></span>
    <span class="incoming-status" data-status="CONFIRMED"></span>
    <span class="incoming-status" data-status="CANCELLED"></span>
    <div class="manager-calendar"><div class="fc">
      <a class="fc-event calendar-booking calendar-cancelled"></a>
    </div></div>
  `
  document.body.append(container)
})
afterAll(() => {
  container.remove()
  style.remove()
})

// Относительная яркость sRGB для непрозрачных цветов палитры и событий на белом фоне.
function luminance(color: string, opacity: number) {
  const hex = color === 'white' ? '#fff' : color
  const full =
    hex.length === 4
      ? hex
          .slice(1)
          .split('')
          .map((c) => c + c)
          .join('')
      : hex.slice(1)
  if (!/^[\da-f]{6}$/i.test(full)) throw new Error('Неизвестный цвет ' + color)
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const channel = parseInt(full.slice(offset, offset + 2), 16) / 255
    const value = channel * opacity + 1 - opacity
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

it.each([
  '.manager-button',
  '.booking-cancel',
  '.resource-status[data-status="active"]',
  '.resource-status[data-status="hidden"]',
  '.incoming-status[data-status="CONFIRMED"]',
  '.incoming-status[data-status="CANCELLED"]',
  '.calendar-cancelled',
])('контраст обычного текста %s не ниже 4.5:1 (WCAG 1.4.3, TG-152)', (selector) => {
  const css = getComputedStyle(container.querySelector(selector)!)
  const opacity = Number(css.opacity || 1)
  const text = luminance(css.color, opacity)
  const background = luminance(css.backgroundColor, opacity)
  expect(
    (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05),
  ).toBeGreaterThanOrEqual(4.5)
})
