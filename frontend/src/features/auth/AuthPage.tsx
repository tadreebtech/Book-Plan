import { destination } from './destination'
import { useState, type FormEvent } from 'react'
import { ApiError } from '../../services/api'
import { signIn, type SessionUser } from '../../services/session'
import Button from '../../components/ui/Button'

interface Props {
  register: boolean
  next: string
  signedIn: (user: SessionUser) => void
}

function authMessage(failure: unknown) {
  if (!(failure instanceof ApiError)) return 'Не удалось связаться с сервером. Повторите попытку.'
  if (failure.code === 'UNAUTHORIZED')
    return 'Проверьте логин и пароль. Возможно, аккаунт заблокирован.'
  if (failure.status === 403) return 'Сессия устарела. Обновите страницу и повторите попытку.'
  if (failure.details.username) return 'Логин занят или содержит недопустимые символы.'
  if (failure.details.email) return 'Укажите корректный адрес электронной почты.'
  if (failure.details.password_confirm || failure.details.password)
    return 'Пароль слишком простой или похож на ваши данные. Выберите другой пароль.'
  return 'Не удалось выполнить запрос. Проверьте данные и повторите попытку.'
}

export default function AuthPage({ register, next, signedIn }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const suffix = next ? '?' + new URLSearchParams({ next }) : ''

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? '')
    const credentials = { username: field('username').trim(), password: field('password') }
    if (!credentials.username) return setError('Укажите логин.')
    if (register && field('password_confirm') !== credentials.password)
      return setError('Пароли не совпадают.')
    const source = window.location.hash
    setBusy(true)
    setError('')
    try {
      const user = await signIn(
        register
          ? {
              ...credentials,
              email: field('email').trim(),
              first_name: field('first_name').trim(),
              last_name: field('last_name').trim(),
              password_confirm: field('password_confirm'),
            }
          : credentials,
      )
      signedIn(user)
      if (window.location.hash === source) window.location.replace(destination(next, user))
    } catch (failure) {
      setError(authMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="account-page container">
      <form className="account-panel auth-form" onSubmit={submit} aria-busy={busy} method="post">
        <p className="eyebrow">Book&amp;Plan</p>
        <h1>{register ? 'Регистрация' : 'Вход в аккаунт'}</h1>
        {next && (
          <p className="account-muted">
            {next.startsWith('/manager/')
              ? 'Для кабинета поставщика нужна роль менеджера.'
              : 'Войдите, чтобы продолжить бронирование.'}
          </p>
        )}
        <fieldset disabled={busy}>
          {register && (
            <div className="account-pair">
              <label>
                Имя
                <input name="first_name" autoComplete="given-name" maxLength={150} />
              </label>
              <label>
                Фамилия
                <input name="last_name" autoComplete="family-name" maxLength={150} />
              </label>
            </div>
          )}
          <label>
            Логин
            <input
              name="username"
              required
              autoComplete="username"
              maxLength={150}
              autoCapitalize="none"
            />
          </label>
          {register && (
            <label>
              Электронная почта
              <input type="email" name="email" required autoComplete="email" maxLength={254} />
            </label>
          )}
          <label>
            Пароль
            <input
              type="password"
              name="password"
              required
              minLength={register ? 8 : undefined}
              autoComplete={register ? 'new-password' : 'current-password'}
              aria-describedby={register ? 'password-hint' : undefined}
            />
          </label>
          {register && (
            <>
              <p id="password-hint" className="account-muted">
                От 8 символов. Избегайте простых паролей и совпадений с логином.
              </p>
              <label>
                Повторите пароль
                <input
                  type="password"
                  name="password_confirm"
                  required
                  autoComplete="new-password"
                />
              </label>
            </>
          )}
          {error && (
            <p className="account-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit">
            {busy ? 'Отправляем…' : register ? 'Создать аккаунт' : 'Войти'}
          </Button>
        </fieldset>
        <a className="account-link" href={(register ? '#login' : '#register') + suffix}>
          {register ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}
        </a>
      </form>
    </section>
  )
}
