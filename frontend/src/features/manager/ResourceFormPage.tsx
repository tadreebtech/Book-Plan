import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactElement, ReactNode } from 'react'
import { managerErrorMessage } from './managerError'
import { isAccessError, ApiError } from '../../services/api'
import {
  createManagerResource,
  managerCategories,
  type CategoryOption,
  managerResource,
  updateManagerResource,
} from '../../services/managerResources'
import { ManagerLoading } from './ManagerAccess'
import {
  EMPTY_RESOURCE,
  RESOURCE_FIELDS,
  resourceFieldErrors,
  resourceFormPayload,
  resourceFormValues,
  validateResourceForm,
} from './resourceForm'
import type { FieldErrors, FormValues, ResourceField } from './resourceForm'
import type { ManagerResource, ResourceInput } from './resourceTypes'
import { MODERATION_LABELS, RESOURCE_KIND_LABELS } from './resourceTypes'
import './resource-form.css'

const HINTS: Partial<Record<ResourceField, string>> = {
  name: 'До 255 символов. Название поможет гостям узнать ваш ресурс.',
  address: 'Необязательно. Гости увидят адрес в каталоге.',
  description: 'Необязательно. Гости увидят описание в карточке ресурса.',
  price: 'Ноль допустим. Дробную часть можно отделить точкой или запятой.',
  capacity: 'Количество гостей или мест, не меньше одного.',
}

const WIDE_FIELDS: ResourceField[] = ['name', 'address', 'description']

interface FieldProps {
  name: ResourceField
  label: string
  error?: string
  children: ReactNode
}

/** Функция, связывающая поле с подписью, подсказкой и сообщением об ошибке */
function Field({ name, label, error, children }: FieldProps): ReactElement {
  return (
    <div
      className={`manager-field resource-form__field ${WIDE_FIELDS.includes(name) ? 'resource-form__field--wide' : ''}`}
    >
      <label htmlFor={`resource-${name}`}>{label}</label>
      {children}
      {HINTS[name] && (
        <p className="resource-form__hint" id={`resource-${name}-hint`}>
          {HINTS[name]}
        </p>
      )}
      {error && (
        <p className="resource-form__error" id={`resource-${name}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** Функция, возвращающая пользователя к списку с уведомлением об успешном сохранении */
function goToResourceList(result: 'created' | 'updated'): void {
  window.location.assign(`/manager/resources?saved=${result}`)
}

interface ResourceFormPageProps {
  resourceId: number | null
  onSaved?: (result: 'created' | 'updated') => void
}

/** Функция, показывающая создание и редактирование ресурса в текущей сессии поставщика */
export default function ResourceFormPage({
  resourceId,
  onSaved = goToResourceList,
}: ResourceFormPageProps): ReactElement {
  const isEditing = resourceId !== null
  const [values, setValues] = useState<FormValues>({ ...EMPTY_RESOURCE })
  const [initial, setInitial] = useState<FormValues>({ ...EMPTY_RESOURCE })
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [resource, setResource] = useState<ManagerResource | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [pageError, setPageError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formMessage, setFormMessage] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [hasSaved, setHasSaved] = useState(false)
  const formError = useRef<HTMLParagraphElement>(null)
  const savingRequest = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const request =
      resourceId === null ? Promise.resolve(null) : managerResource(resourceId, controller.signal)
    Promise.all([request, managerCategories(controller.signal)]).then(
      ([item, options]) => {
        if (controller.signal.aborted) return
        setCategories(options)
        const data = item ? resourceFormValues(item) : { ...EMPTY_RESOURCE }
        setResource(item)
        setInitial(data)
        setValues(data)
        setState('ready')
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        setPageError(managerErrorMessage(error))
        setState('error')
      },
    )
    return () => {
      controller.abort()
      savingRequest.current?.abort()
    }
  }, [resourceId, attempt])

  // После ответа API поля доступны для фокуса только после снятия disabled с fieldset.
  useEffect(() => {
    if (!formMessage || isSaving) return
    const first = RESOURCE_FIELDS.find((field) => errors[field])
    const target = first ? document.getElementById(`resource-${first}`) : formError.current
    target?.focus()
  }, [errors, formMessage, isSaving])

  /** Функция, обновляющая поле и убирающая его прежнюю ошибку */
  function change(field: ResourceField, value: string): void {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => {
      const next = { ...current }
      delete next[field]
      return next
    })
    setFormMessage('')
  }

  /** Функция, предоставляющая доступные подписи для полей и ошибок */
  function attributes(field: ResourceField): {
    id: string
    'aria-invalid': boolean
    'aria-describedby': string | undefined
  } {
    const descriptions = [
      HINTS[field] && `resource-${field}-hint`,
      errors[field] && `resource-${field}-error`,
    ].filter(Boolean)
    return {
      id: `resource-${field}`,
      'aria-invalid': Boolean(errors[field]),
      'aria-describedby': descriptions.join(' ') || undefined,
    }
  }

  /** Функция, проверяющая поля до запроса и сохраняющая только разрешённые данные */
  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (savingRequest.current || hasSaved || (!isEditing && !categories.length)) return
    const validation = validateResourceForm(values, isEditing ? initial : undefined)
    setErrors(validation)
    if (Object.keys(validation).length) {
      setFormMessage('Проверьте выделенные поля.')
      return
    }
    const input = resourceFormPayload(values, isEditing ? initial : undefined)
    if (isEditing && !Object.keys(input).length) return
    const controller = new AbortController()
    savingRequest.current = controller
    setIsSaving(true)
    setFormMessage('')
    try {
      if (resourceId === null) {
        await createManagerResource(input as ResourceInput, controller.signal)
      } else {
        await updateManagerResource(resourceId, input, controller.signal)
      }
      if (controller.signal.aborted) return
      setHasSaved(true)
      onSaved(resourceId === null ? 'created' : 'updated')
    } catch (error) {
      if (controller.signal.aborted) return
      if (isAccessError(error) || (error instanceof ApiError && error.status === 404)) {
        setPageError(managerErrorMessage(error))
        setState('error')
      } else {
        setErrors(resourceFieldErrors(error))
        setFormMessage(managerErrorMessage(error))
      }
    } finally {
      savingRequest.current = null
      if (!controller.signal.aborted) setIsSaving(false)
    }
  }

  const hasChanges = RESOURCE_FIELDS.some((field) => values[field] !== initial[field])

  return (
    <>
      <a className="resource-form__back" href="/manager/resources">
        ← К моим ресурсам
      </a>
      <div className="manager-heading">
        <div>
          <p className="eyebrow">Кабинет поставщика</p>
          <h1>{isEditing ? 'Редактировать ресурс' : 'Создать ресурс'}</h1>
          <p>
            {isEditing
              ? 'Обновите название и параметры своего ресурса.'
              : 'Заполните данные — новый ресурс будет отправлен на модерацию.'}
          </p>
        </div>
      </div>
      {state === 'loading' && <ManagerLoading text="Загружаем форму…" />}
      {state === 'error' && (
        <section className="manager-state" role="alert">
          <h2>Не удалось открыть ресурс</h2>
          <p>{pageError}</p>
          <div className="manager-actions">
            <button
              className="manager-button"
              type="button"
              onClick={() => {
                setState('loading')
                setPageError('')
                setErrors({})
                setAttempt((value) => value + 1)
              }}
            >
              Повторить
            </button>
            <a className="manager-button manager-button--secondary" href="/manager/resources">
              К списку ресурсов
            </a>
          </div>
        </section>
      )}
      {state === 'ready' && (
        <form
          className="resource-form"
          noValidate
          onSubmit={(event) => void save(event)}
          aria-busy={isSaving}
        >
          <div className="resource-form__intro">
            <h2>Основная информация</h2>
            <p>Укажите понятное название и параметры, по которым гости смогут выбрать ресурс.</p>
          </div>
          {resource && (
            <p className="resource-form__moderation">
              Модерация: {MODERATION_LABELS[resource.moderation_status]}
            </p>
          )}
          {resource?.rejection_reason && (
            <p className="manager-notice">Причина отклонения: {resource.rejection_reason}</p>
          )}
          {formMessage && (
            <p
              ref={formError}
              tabIndex={-1}
              className="manager-notice manager-notice--error"
              role="alert"
            >
              {formMessage}
            </p>
          )}
          <fieldset disabled={isSaving || hasSaved}>
            <div className="resource-form__fields">
              <Field name="name" label="Название ресурса" error={errors.name}>
                <input
                  {...attributes('name')}
                  value={values.name}
                  onChange={(event) => change('name', event.target.value)}
                  maxLength={255}
                  required
                  autoComplete="off"
                  placeholder="Например, светлый зал для встреч"
                />
              </Field>
              <Field name="address" label="Адрес" error={errors.address}>
                <input
                  {...attributes('address')}
                  value={values.address}
                  onChange={(event) => change('address', event.target.value)}
                  maxLength={255}
                  autoComplete="off"
                  placeholder="Например, корпус М, улица Мира, 19, 3 этаж"
                />
              </Field>
              <Field name="description" label="Описание" error={errors.description}>
                <textarea
                  {...attributes('description')}
                  value={values.description}
                  onChange={(event) => change('description', event.target.value)}
                  maxLength={2000}
                  rows={5}
                  placeholder="Например, светлая аудитория для семинаров и защиты проектов"
                />
              </Field>
              <Field name="kind" label="Вид ресурса" error={errors.kind}>
                <select
                  {...attributes('kind')}
                  required
                  value={values.kind}
                  onChange={(event) => change('kind', event.target.value)}
                >
                  <option value="">Выберите вид ресурса</option>
                  {Object.entries(RESOURCE_KIND_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field name="category" label="Категория" error={errors.category}>
                <select
                  {...attributes('category')}
                  required={!isEditing || initial.category !== ''}
                  value={values.category}
                  onChange={(event) => change('category', event.target.value)}
                >
                  <option value="">
                    {isEditing && !initial.category ? 'Без категории' : 'Выберите категорию'}
                  </option>
                  {initial.category &&
                    !categories.some((item) => String(item.id) === initial.category) && (
                      <option value={initial.category}>
                        {resource?.category_name || 'Категория №' + initial.category} (неактивна)
                      </option>
                    )}
                  {categories.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                {!categories.length && (
                  <p role="status">
                    Нет активных категорий. Обратитесь к администратору.
                    {isEditing && ' Остальные поля можно изменить.'}
                  </p>
                )}
              </Field>
              <Field name="price" label="Цена" error={errors.price}>
                <input
                  {...attributes('price')}
                  required={!isEditing || initial.price !== ''}
                  value={values.price}
                  onChange={(event) => change('price', event.target.value)}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Например, 1200,50"
                />
              </Field>
              <Field name="capacity" label="Вместимость" error={errors.capacity}>
                <input
                  {...attributes('capacity')}
                  required
                  value={values.capacity}
                  onChange={(event) => change('capacity', event.target.value)}
                  type="number"
                  min={1}
                  max={2147483647}
                  step={1}
                  placeholder="Например, 30"
                />
              </Field>
            </div>
          </fieldset>
          <div className="resource-form__footer">
            <p className="manager-muted">
              {isEditing
                ? 'Сохраняются только изменённые поля.'
                : 'После сохранения ресурс появится в вашем списке.'}
            </p>
            <div className="manager-actions">
              <button
                className="manager-button manager-button--secondary"
                type="button"
                disabled={isSaving}
                onClick={() => window.location.assign('/manager/resources')}
              >
                Отмена
              </button>
              <button
                className="manager-button"
                type="submit"
                disabled={isSaving || hasSaved || (isEditing ? !hasChanges : !categories.length)}
              >
                {isSaving
                  ? 'Сохраняем…'
                  : hasSaved
                    ? 'Сохранено'
                    : isEditing
                      ? 'Сохранить изменения'
                      : 'Создать ресурс'}
              </button>
            </div>
          </div>
        </form>
      )}
    </>
  )
}
