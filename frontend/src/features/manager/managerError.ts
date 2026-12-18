import { ApiError, isAccessError } from '../../services/api'

export const blockWarning =
  'В этом интервале уже есть бронирование или блокировка. Существующие записи сохранятся.'

/** Функция, возвращающая безопасное сообщение об ошибке для пользователя */
export function managerErrorMessage(error: unknown): string {
  if (isAccessError(error)) return 'Войдите в активный аккаунт поставщика ресурсов.'
  if (error instanceof ApiError) {
    if (error.code === 'RESOURCE_HAS_ACTIVE_BOOKINGS') {
      return 'Ресурс нельзя скрыть: у него есть действующие подтверждённые бронирования.'
    }
    if (error.status === 404) return 'Ресурс не найден или больше недоступен.'
    if (error.status === 400) return 'Проверьте введённые данные и попробуйте ещё раз.'
    return 'Не удалось выполнить запрос. Попробуйте ещё раз.'
  }
  return 'Не удалось связаться с сервером. Проверьте соединение и попробуйте ещё раз.'
}
