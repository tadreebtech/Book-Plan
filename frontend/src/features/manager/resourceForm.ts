import { ApiError } from '../../services/api'
import type { ManagerResource, ResourceInput, ResourceKind } from './resourceTypes'
import { RESOURCE_KIND_LABELS } from './resourceTypes'

export type ResourceField =
  'name' | 'address' | 'description' | 'kind' | 'category' | 'price' | 'capacity'
export type FieldErrors = Partial<Record<ResourceField, string>>
export type FormValues = Record<ResourceField, string>

export const EMPTY_RESOURCE: FormValues = {
  name: '',
  address: '',
  description: '',
  kind: '',
  category: '',
  price: '',
  capacity: '',
}
export const RESOURCE_FIELDS: ResourceField[] = [
  'name',
  'address',
  'description',
  'kind',
  'category',
  'price',
  'capacity',
]

function isOptional(field: ResourceField): boolean {
  return field === 'address' || field === 'description'
}

/** Функция, переводящая карточку ресурса в редактируемые значения без потери пустой цены */
export function resourceFormValues(resource: ManagerResource): FormValues {
  return {
    name: resource.name,
    address: resource.address,
    description: resource.description,
    kind: resource.kind,
    category: resource.category === null ? '' : String(resource.category),
    price: resource.price ?? '',
    capacity: String(resource.capacity),
  }
}

/** Функция, проверяющая обязательные поля создания или изменённые поля редактирования */
export function validateResourceForm(values: FormValues, initial?: FormValues): FieldErrors {
  const errors: FieldErrors = {}
  /** Функция, определяющая необходимость проверки поля для текущего режима формы */
  const check = (field: ResourceField): boolean => !initial || values[field] !== initial[field]
  if (check('name') && (!values.name.trim() || Array.from(values.name.trim()).length > 255)) {
    errors.name = 'Укажите название от 1 до 255 символов.'
  }
  if (check('address') && Array.from(values.address.trim()).length > 255) {
    errors.address = 'Адрес не должен быть длиннее 255 символов.'
  }
  if (check('description') && Array.from(values.description.trim()).length > 2000) {
    errors.description = 'Описание не должно быть длиннее 2000 символов.'
  }
  if (check('kind') && !Object.hasOwn(RESOURCE_KIND_LABELS, values.kind)) {
    errors.kind = 'Выберите вид ресурса.'
  }
  if (
    check('category') &&
    (!/^[1-9]\d*$/.test(values.category) || !Number.isSafeInteger(Number(values.category)))
  ) {
    errors.category = 'Выберите категорию.'
  }
  if (check('price') && !/^\d{1,10}(?:[.,]\d{1,2})?$/.test(values.price.trim())) {
    errors.price = 'Укажите неотрицательную цену: до 10 цифр и до 2 знаков после запятой.'
  }
  if (
    check('capacity') &&
    (!/^\d+$/.test(values.capacity.trim()) ||
      !Number.isSafeInteger(Number(values.capacity)) ||
      Number(values.capacity) < 1 ||
      Number(values.capacity) > 2147483647)
  ) {
    errors.capacity = 'Укажите целое число от 1 до 2147483647.'
  }
  return errors
}

/** Функция, формирующая данные API и исключающая неизменённые поля из PATCH */
export function resourceFormPayload(
  values: FormValues,
  initial?: FormValues,
): Partial<ResourceInput> {
  const input: ResourceInput = {
    name: values.name.trim(),
    address: values.address.trim(),
    description: values.description.trim(),
    kind: values.kind as ResourceKind,
    category: Number(values.category),
    price: values.price.trim().replace(',', '.'),
    capacity: Number(values.capacity),
  }
  // При редактировании пустая строка очищает прежнее значение,
  // при создании незаполненные необязательные поля не передаются.
  const fields = RESOURCE_FIELDS.filter((field) =>
    initial ? values[field] !== initial[field] : input[field] !== '' || !isOptional(field),
  )
  return Object.fromEntries(fields.map((field) => [field, input[field]])) as Partial<ResourceInput>
}

/** Функция, извлекающая понятные сообщения полей из общего формата ошибок backend */
export function resourceFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiError) || error.status !== 400) return {}
  const fields: FieldErrors = {}
  for (const field of RESOURCE_FIELDS) {
    const value = error.details[field]
    const messages = Array.isArray(value)
      ? value.filter((item) => typeof item === 'string')
      : typeof value === 'string'
        ? [value]
        : []
    if (messages.length) {
      fields[field] = messages
        .map((message) => {
          if (field === 'category' && message.startsWith('Invalid pk'))
            return 'Категория больше недоступна. Выберите другую.'
          if (message === 'This field is required.') return 'Заполните это поле.'
          if (message === 'A valid integer is required.') return 'Введите целое число.'
          return message
        })
        .join(' ')
    }
  }
  return fields
}
