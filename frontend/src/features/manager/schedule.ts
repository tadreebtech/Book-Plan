/** Один рабочий интервал в формате API (TG-163) */
export interface ScheduleRule {
  weekday: number
  start_time: string
  end_time: string
}

/** Интервал в форме: время в формате ЧЧ:ММ, как у поля type="time" */
export interface TimeRange {
  start: string
  end: string
}

/** Состояние одного дня недели в форме */
export interface DaySchedule {
  open: boolean
  ranges: TimeRange[]
}

export type WeekSchedule = DaySchedule[]

/** Ошибки формы: по дню недели, затем по номеру интервала */
export type ScheduleErrors = Record<number, { day?: string; ranges: Record<number, string> }>

/** Дни недели в порядке API: 0 — понедельник, 6 — воскресенье */
export const WEEKDAYS = [
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
  'Воскресенье',
]

export const DEFAULT_RANGE: TimeRange = { start: '09:00', end: '18:00' }

/** Функция, переводящая время API "09:00:00" в значение поля "09:00" */
function toInputTime(value: string): string {
  return value.endsWith(':00') && value.length === 8 ? value.slice(0, 5) : value
}

/** Функция, переводящая значение поля "09:00" во время API "09:00:00" */
function toApiTime(value: string): string {
  return value.length === 5 ? `${value}:00` : value
}

/** Функция, создающая неделю, в которой все дни закрыты */
export function emptyWeek(): WeekSchedule {
  return WEEKDAYS.map(() => ({ open: false, ranges: [] }))
}

/** Функция, собирающая форму из правил API, отсортированных по времени начала */
export function weekFromRules(rules: ScheduleRule[]): WeekSchedule {
  const week = emptyWeek()
  const sorted = [...rules].sort(
    (a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time),
  )
  for (const rule of sorted) {
    const day = week[rule.weekday]
    if (!day) continue
    day.open = true
    day.ranges.push({ start: toInputTime(rule.start_time), end: toInputTime(rule.end_time) })
  }
  return week
}

/** Функция, превращающая форму в тело PUT; закрытые дни не отправляются */
export function rulesFromWeek(week: WeekSchedule): ScheduleRule[] {
  return week.flatMap((day, weekday) =>
    day.open
      ? day.ranges.map((range) => ({
          weekday,
          start_time: toApiTime(range.start),
          end_time: toApiTime(range.end),
        }))
      : [],
  )
}

/** Функция, проверяющая форму по тем же правилам, что и backend */
export function validateWeek(week: WeekSchedule): ScheduleErrors {
  const errors: ScheduleErrors = {}
  week.forEach((day, weekday) => {
    if (!day.open) return
    const dayErrors: ScheduleErrors[number] = { ranges: {} }
    if (!day.ranges.length)
      dayErrors.day = 'Добавьте хотя бы один интервал или отметьте день выходным.'
    day.ranges.forEach((range, index) => {
      if (!range.start || !range.end) {
        dayErrors.ranges[index] = 'Укажите время начала и окончания.'
      } else if (range.start >= range.end) {
        dayErrors.ranges[index] = 'Начало должно быть раньше окончания.'
      }
    })
    const ordered = day.ranges
      .map((range, index) => ({ ...range, index }))
      .filter((range) => range.start && range.end && range.start < range.end)
      .sort((a, b) => a.start.localeCompare(b.start))
    for (let i = 1; i < ordered.length; i += 1) {
      if (ordered[i].start < ordered[i - 1].end) {
        dayErrors.ranges[ordered[i].index] = 'Интервал пересекается с другим интервалом этого дня.'
      }
    }
    if (dayErrors.day || Object.keys(dayErrors.ranges).length) errors[weekday] = dayErrors
  })
  return errors
}

/** Функция, сообщающая, есть ли в форме ошибки */
export function hasErrors(errors: ScheduleErrors): boolean {
  return Object.keys(errors).length > 0
}

/** Функция, копирующая расписание выбранного дня на все дни недели */
export function copyDayToAll(week: WeekSchedule, source: number): WeekSchedule {
  const day = week[source]
  return week.map(() => ({ open: day.open, ranges: day.ranges.map((range) => ({ ...range })) }))
}

/** Функция, сравнивающая две недели по данным, которые уйдут в API */
export function sameWeek(first: WeekSchedule, second: WeekSchedule): boolean {
  return JSON.stringify(rulesFromWeek(first)) === JSON.stringify(rulesFromWeek(second))
}
