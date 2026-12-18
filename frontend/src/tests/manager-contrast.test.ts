import { afterAll, beforeAll, expect, it } from 'vitest'
import buttons from '../components/ui/Button.css?inline'
import pills from '../components/ui/StatusPill.css?inline'
import account from '../styles/account.css?inline'
import calendar from '../features/manager/calendar/calendar.css?inline'
import manager from '../features/manager/manager-base.css?inline'
import resources from '../features/manager/resource-list.css?inline'
import tokens from '../styles/tokens.css?inline'

// Vitest не вставляет CSS приложения в DOM. Проверяем цвета из настоящих стилей.
const style = document.createElement('style')
const container = document.createElement('div')
beforeAll(() => {
  style.textContent = [tokens, manager, resources, buttons, pills, account, calendar].join('\n')
  document.head.append(style)
  container.innerHTML = `
    <button class="manager-button"></button>
    <button class="manager-button manager-button--danger"></button>
    <span class="resource-status" data-status="active"></span>
    <span class="resource-status" data-status="hidden"></span>
    <p class="account-error"></p>
    <button class="btn btn--ghost"></button>
    <button class="btn btn--danger"></button>
    <span class="pill" data-status="COMPLETED"></span>
    <span class="pill" data-status="CONFIRMED"></span>
    <span class="pill" data-status="CANCELLED"></span>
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
  '.btn--ghost',
  '.btn--danger',
  '.account-error',
  '.pill[data-status="COMPLETED"]',
  '.manager-button--danger',
  '.resource-status[data-status="active"]',
  '.resource-status[data-status="hidden"]',
  '.pill[data-status="CONFIRMED"]',
  '.pill[data-status="CANCELLED"]',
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
