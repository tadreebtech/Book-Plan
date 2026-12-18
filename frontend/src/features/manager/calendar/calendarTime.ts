import { DateTime } from 'luxon'

export const zone = 'Europe/Moscow'

export function displayTime(iso: string) {
  return DateTime.fromISO(iso, { zone }).setLocale('ru').toFormat('d MMM yyyy, HH:mm')
}

// datetime-local не содержит смещения. Интерпретируем ввод в зоне расписания.
export function inputTime(date: DateTime) {
  return date.setZone(zone).toFormat("yyyy-MM-dd'T'HH:mm")
}

export function blockPeriod(start: string, end: string) {
  const from = DateTime.fromISO(start, { zone })
  const to = DateTime.fromISO(end, { zone })
  if (!from.isValid || !to.isValid) return 'Укажите дату и время начала и окончания.'
  if (to <= from) return 'Окончание должно быть позже начала.'
  if (from.toMillis() < Date.now()) return 'Блокировка не может начинаться в прошлом.'
  return { start: from, end: to }
}

export function slotStart(date: Date, allDay: boolean) {
  const selected = DateTime.fromJSDate(date, { zone })
  if (!allDay) return selected
  const morning = selected.startOf('day').plus({ hours: 9 })
  const now = DateTime.now().setZone(zone)
  if (morning.hasSame(now, 'day') && morning <= now) {
    const next = now.startOf('hour').plus({ minutes: now.minute < 30 ? 30 : 60 })
    return next.hasSame(now, 'day') ? next : now.startOf('minute').plus({ minutes: 1 })
  }
  return morning
}
