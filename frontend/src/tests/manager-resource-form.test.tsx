import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import App from '../App'
import { categoryOptions, managerSession, resource, response } from './apiFixtures'
import ManagerAccess from '../features/manager/ManagerAccess'
import ResourceFormPage from '../features/manager/ResourceFormPage'
import type { ManagerResource } from '../features/manager/resourceTypes'

const existing = resource({ id: 12 })

describe('Форма ресурса', () => {
  let container: HTMLDivElement
  let root: Root
  let fetchMock: Mock<typeof fetch>
  let saved: Mock<(result: 'created' | 'updated') => void>

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    window.history.replaceState({}, '', '/manager/resources/new')
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    fetchMock = vi.fn<typeof fetch>()
    saved = vi.fn<(result: 'created' | 'updated') => void>()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    container.remove()
    document.cookie = 'csrftoken=; Max-Age=0; path=/'
    window.history.replaceState({}, '', '/')
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  /** Функция, предоставляющая реальные формы ответов ролей, справочника и карточки */
  function serve(item: ManagerResource = existing): void {
    fetchMock.mockImplementation(async (input, options) => {
      const url = String(input)
      if (options?.method === 'POST' || options?.method === 'PATCH') {
        return response(item, options.method === 'POST' ? 201 : 200)
      }
      if (url.startsWith('/api/v1/manager/categories/?')) return categoryOptions()
      if (url === '/api/v1/auth/session/') return response(managerSession)
      if (url === `/api/v1/manager/resources/${item.id}/`) return response(item)
      return response({ code: 'NOT_FOUND' }, 404)
    })
  }

  /** Функция, открывающая форму только через серверную проверку доступа */
  async function renderForm(resourceId: number | null = null): Promise<void> {
    await act(async () =>
      root.render(
        <ManagerAccess>
          <ResourceFormPage resourceId={resourceId} onSaved={saved} />
        </ManagerAccess>,
      ),
    )
  }

  /** Функция, изменяющая значение через событие пользовательского ввода */
  async function change(name: string, value: string): Promise<void> {
    const field = container.querySelector(`#resource-${name}`) as
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    await act(async () => {
      if (field instanceof HTMLSelectElement) {
        field.value = value
        field.dispatchEvent(new Event('change', { bubbles: true }))
      } else {
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')!.set!.call(
          field,
          value,
        )
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
  }

  /** Функция, заполняющая допустимые данные для создания ресурса */
  async function fillValid(): Promise<void> {
    await change('name', '  Новый зал  ')
    await change('kind', 'UNIVERSITY_ROOM')
    await change('category', '1')
    await change('price', '0,50')
    await change('capacity', '30')
  }

  /** Функция, отправляющая событие сохранения формы */
  async function submit(): Promise<void> {
    await act(async () =>
      container
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
    )
  }

  it.each(['UNAUTHORIZED', 'ACCESS_DENIED'])('не раскрывает форму при %s', async (code) => {
    fetchMock.mockResolvedValue(response({ code }, 403))

    await renderForm()

    expect(container.textContent).toContain('Доступ только поставщикам')
    expect(container.querySelector('form')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('показывает клиентские ошибки до POST', async () => {
    serve()
    await renderForm()

    await submit()

    for (const name of ['name', 'kind', 'category', 'price', 'capacity']) {
      expect(container.querySelector(`#resource-${name}-error`)?.textContent).toBeTruthy()
      expect(container.querySelector(`#resource-${name}`)?.getAttribute('aria-invalid')).toBe(
        'true',
      )
    }
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
    expect(document.activeElement?.id).toBe('resource-name')
  })

  it.each([
    ['price', '-1'],
    ['price', '1.234'],
    ['price', '10000000000'],
    ['capacity', '0'],
    ['capacity', '1.5'],
  ])('проверяет ограничение поля %s = %s', async (name, value) => {
    serve()
    await renderForm()
    await fillValid()
    await change(name, value)

    await submit()

    expect(container.querySelector(`#resource-${name}-error`)?.textContent).toBeTruthy()
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  })

  it('создаёт ресурс через POST с нормализованной ценой и CSRF', async () => {
    serve()
    document.cookie = 'csrftoken=form-test-token; path=/'
    await renderForm()
    await fillValid()

    await submit()

    const [url, options] = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(url).toBe('/api/v1/manager/resources/')
    expect(JSON.parse(String(options?.body))).toEqual({
      name: 'Новый зал',
      kind: 'UNIVERSITY_ROOM',
      category: 1,
      price: '0.50',
      capacity: 30,
    })
    expect(new Headers(options?.headers).get('X-CSRFToken')).toBe('form-test-token')
    expect(new Headers(options?.headers).get('Content-Type')).toBe('application/json')
    expect(options?.credentials).toBe('same-origin')
    expect(saved).toHaveBeenCalledExactlyOnceWith('created')
  })

  it('загружает карточку и отправляет только изменённое поле PATCH', async () => {
    serve()
    await renderForm(12)
    expect((container.querySelector('#resource-name') as HTMLInputElement).value).toBe(
      existing.name,
    )
    expect((container.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(
      true,
    )
    await change('name', 'Другое название')

    await submit()

    const [url, options] = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!
    expect(url).toBe('/api/v1/manager/resources/12/')
    expect(JSON.parse(String(options?.body))).toEqual({ name: 'Другое название' })
    expect(saved).toHaveBeenCalledExactlyOnceWith('updated')
  })

  const sent = (method: string) =>
    JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === method)![1]?.body))

  it('ставит необязательный адрес после названия и передаёт его при создании', async () => {
    serve()
    await renderForm()
    const fields = [...container.querySelectorAll('.resource-form__fields [id^="resource-"]')]
      .filter((element) => element.matches('input, select'))
      .map((element) => element.id)
    expect(fields.slice(0, 2)).toEqual(['resource-name', 'resource-address'])
    const address = container.querySelector<HTMLInputElement>('#resource-address')!
    expect(address.required).toBe(false)
    expect(address.maxLength).toBe(255)
    expect(document.getElementById('resource-address-hint')?.textContent).toContain('Необязательно')
    await fillValid()
    await change('address', '  Корпус М, 3 этаж  ')

    await submit()

    expect(sent('POST').address).toBe('Корпус М, 3 этаж')
  })

  it.each([
    ['изменяет', 'Корпус Э', 'Корпус Э'],
    ['очищает', '', ''],
  ])('%s адрес отдельным PATCH', async (_, value, expected) => {
    serve({ ...existing, address: 'Корпус М' })
    await renderForm(12)
    expect(container.querySelector<HTMLInputElement>('#resource-address')?.value).toBe('Корпус М')
    await change('address', value)

    await submit()

    expect(sent('PATCH')).toEqual({ address: expected })
    expect(saved).toHaveBeenCalledExactlyOnceWith('updated')
  })

  it('не передаёт неизменённый адрес при редактировании', async () => {
    serve({ ...existing, address: 'Корпус М' })
    await renderForm(12)
    await change('capacity', '31')

    await submit()

    expect(sent('PATCH')).toEqual({ capacity: 31 })
  })

  it('не отправляет слишком длинный адрес', async () => {
    serve()
    await renderForm()
    await fillValid()
    await change('address', 'а'.repeat(256))

    await submit()

    expect(container.querySelector('#resource-address-error')?.textContent).toContain('255')
    expect(document.activeElement?.id).toBe('resource-address')
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  })

  it('показывает ошибку backend под полем адреса', async () => {
    serve()
    const normalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, options) =>
      options?.method === 'POST'
        ? Promise.resolve(
            response({ code: 'VALIDATION_ERROR', details: { address: ['Проверьте адрес.'] } }, 400),
          )
        : normalFetch(input, options),
    )
    await renderForm()
    await fillValid()

    await submit()

    expect(container.querySelector('#resource-address-error')?.textContent).toBe('Проверьте адрес.')
    expect(document.activeElement?.id).toBe('resource-address')
  })

  it.each([undefined, null, 5])('не принимает карточку с адресом %s', async (address) => {
    serve({ ...existing, address: address as unknown as string })

    await renderForm(12)

    expect(container.querySelector('form')).toBeNull()
    expect(container.textContent).toContain('Не удалось открыть ресурс')
  })

  it('ставит необязательное описание после адреса и передаёт его с переносами', async () => {
    serve()
    await renderForm()
    const fields = [...container.querySelectorAll('.resource-form__fields [id^="resource-"]')]
      .filter((element) => element.matches('input, select, textarea'))
      .map((element) => element.id)
    expect(fields.slice(0, 3)).toEqual([
      'resource-name',
      'resource-address',
      'resource-description',
    ])
    const description = container.querySelector<HTMLTextAreaElement>('#resource-description')!
    expect(description.tagName).toBe('TEXTAREA')
    expect(description.required).toBe(false)
    expect(description.maxLength).toBe(2000)
    expect(document.getElementById('resource-description-hint')?.textContent).toContain(
      'в карточке ресурса',
    )
    await fillValid()
    await change('description', '  Светлый зал.\nЕсть проектор.  ')

    await submit()

    expect(sent('POST').description).toBe('Светлый зал.\nЕсть проектор.')
  })

  it.each([
    ['изменяет', 'Новое описание', 'Новое описание'],
    ['очищает', '', ''],
  ])('%s описание отдельным PATCH', async (_, value, expected) => {
    serve({ ...existing, description: 'Прежнее описание' })
    await renderForm(12)
    expect(container.querySelector<HTMLTextAreaElement>('#resource-description')?.value).toBe(
      'Прежнее описание',
    )
    await change('description', value)

    await submit()

    expect(sent('PATCH')).toEqual({ description: expected })
  })

  it('не передаёт неизменённое описание при редактировании', async () => {
    serve({ ...existing, description: 'Прежнее описание' })
    await renderForm(12)
    await change('capacity', '31')

    await submit()

    expect(sent('PATCH')).toEqual({ capacity: 31 })
  })

  it('не отправляет слишком длинное описание', async () => {
    serve()
    await renderForm()
    await fillValid()
    await change('description', 'а'.repeat(2001))

    await submit()

    expect(container.querySelector('#resource-description-error')?.textContent).toContain('2000')
    expect(document.activeElement?.id).toBe('resource-description')
    expect(fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
  })

  it('показывает ошибку backend под полем описания', async () => {
    serve()
    const normalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, options) =>
      options?.method === 'POST'
        ? Promise.resolve(
            response(
              { code: 'VALIDATION_ERROR', details: { description: ['Проверьте описание.'] } },
              400,
            ),
          )
        : normalFetch(input, options),
    )
    await renderForm()
    await fillValid()

    await submit()

    expect(container.querySelector('#resource-description-error')?.textContent).toBe(
      'Проверьте описание.',
    )
    expect(document.activeElement?.id).toBe('resource-description')
  })

  it.each([undefined, null, 5])('не принимает карточку с описанием %s', async (description) => {
    serve({ ...existing, description: description as unknown as string })

    await renderForm(12)

    expect(container.querySelector('form')).toBeNull()
    expect(container.textContent).toContain('Не удалось открыть ресурс')
  })

  it('не подтверждает сохранение, если сервер вернул другой ресурс', async () => {
    serve()
    await renderForm(existing.id)
    await change('name', 'Новый зал')
    fetchMock.mockResolvedValueOnce(response(resource({ id: 99 })))
    await submit()
    expect(saved).not.toHaveBeenCalled()
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
    expect(container.querySelector<HTMLInputElement>('#resource-name')?.value).toBe('Новый зал')
  })

  it('сохраняет пустые старые поля при изменении названия', async () => {
    serve({ ...existing, category: null, price: null })
    await renderForm(12)
    await change('name', 'Ресурс без цены')

    await submit()

    const [, options] = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!
    expect(JSON.parse(String(options?.body))).toEqual({ name: 'Ресурс без цены' })
  })

  it('показывает ошибки backend под полями и оставляет введённые данные', async () => {
    serve()
    const normalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, options) =>
      options?.method === 'POST'
        ? Promise.resolve(
            response(
              {
                code: 'VALIDATION_ERROR',
                details: { price: ['Недопустимая цена.'], name: ['Проверьте название.'] },
              },
              400,
            ),
          )
        : normalFetch(input, options),
    )
    await renderForm()
    await fillValid()

    await submit()

    expect(document.activeElement?.id).toBe('resource-name')
    expect(container.querySelector('#resource-price-error')?.textContent).toBe('Недопустимая цена.')
    expect(container.querySelector('#resource-name-error')?.textContent).toBe('Проверьте название.')
    expect((container.querySelector('#resource-name') as HTMLInputElement).value).toBe(
      '  Новый зал  ',
    )
    expect(saved).not.toHaveBeenCalled()
    expect((container.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(
      false,
    )
  })

  it('блокирует кнопку и повторную отправку во время сохранения', async () => {
    serve()
    const normalFetch = fetchMock.getMockImplementation()!
    let resolveSave!: (value: Response) => void
    const pending = new Promise<Response>((resolve) => {
      resolveSave = resolve
    })
    fetchMock.mockImplementation((input, options) =>
      options?.method === 'POST' ? pending : normalFetch(input, options),
    )
    await renderForm()
    await fillValid()

    await submit()
    const button = container.querySelector<HTMLButtonElement>('button[type="submit"]')!
    expect(button.disabled).toBe(true)
    expect(button.textContent).toBe('Сохраняем…')
    expect(container.querySelector('fieldset')!.disabled).toBe(true)
    await submit()
    expect(fetchMock.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1)
    await act(async () => resolveSave(response(existing, 201)))
    expect(saved).toHaveBeenCalledExactlyOnceWith('created')
  })

  it('не показывает карточку чужого или отсутствующего ресурса', async () => {
    serve()

    await renderForm(999)

    expect(container.textContent).toContain('Ресурс не найден или больше недоступен.')
    expect(container.querySelector('form')).toBeNull()
    expect(saved).not.toHaveBeenCalled()
  })

  it('блокирует создание без категорий, но разрешает правки существующего ресурса', async () => {
    const empty = () => response({ count: 0, page: 1, page_size: 100, results: [] })
    fetchMock.mockResolvedValueOnce(response(managerSession)).mockResolvedValueOnce(empty())
    await renderForm()
    const saveButton = () => container.querySelector<HTMLButtonElement>('button[type=submit]')!
    expect(container.textContent).toContain('Нет активных категорий')
    expect(saveButton().disabled).toBe(true)
    await submit()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    fetchMock.mockResolvedValueOnce(response(existing)).mockResolvedValueOnce(empty())
    await renderForm(existing.id)
    await change('name', 'Обновлённая аудитория')
    expect(saveButton().disabled).toBe(false)
    fetchMock.mockResolvedValueOnce(response(existing))
    await submit()
    expect(saved).toHaveBeenCalledWith('updated')
  })

  it('показывает названия активных категорий в форме', async () => {
    serve()
    await renderForm()
    const select = container.querySelector<HTMLSelectElement>('#resource-category')!
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'Выберите категорию',
      'Аудитории',
      'Кафе',
    ])
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/manager/categories/?page_size=100&page=1',
      expect.anything(),
    )
  })

  it('сохраняет прежнюю неактивную категорию при обновлении другого поля', async () => {
    serve({ ...existing, category: 98, category_name: 'Прежняя' })
    await renderForm(12)
    expect(container.querySelector('#resource-category')?.textContent).toContain(
      'Прежняя (неактивна)',
    )
    await change('name', 'Другой зал')
    await submit()
    expect(JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body))).toEqual({ name: 'Другой зал' })
  })

  it('выводит ошибку неизвестного ID категории от существующего API ресурсов', async () => {
    serve()
    const normalFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation((input, options) =>
      options?.method === 'POST'
        ? Promise.resolve(
            response(
              {
                code: 'VALIDATION_ERROR',
                details: {
                  category: ['Категория не найдена.'],
                },
              },
              400,
            ),
          )
        : normalFetch(input, options),
    )
    await renderForm()
    await fillValid()
    await change('category', '2')

    await submit()

    expect(container.querySelector('#resource-category-error')?.textContent).toBe(
      'Категория не найдена.',
    )
    expect((container.querySelector('#resource-category') as HTMLSelectElement).value).toBe('2')
    expect(saved).not.toHaveBeenCalled()
  })

  it('передаёт ID из адреса редактирования в форму', async () => {
    serve()
    window.history.replaceState({}, '', '/manager/resources/12/edit/')
    await act(async () => root.render(<App />))
    expect(container.querySelector('h1')?.textContent).toBe('Редактировать ресурс')
    expect(container.querySelector<HTMLInputElement>('#resource-name')?.value).toBe(existing.name)
  })

  it('открывает форму через маршрут App', async () => {
    serve()

    await act(async () => root.render(<App />))

    expect(container.querySelector('h1')?.textContent).toBe('Создать ресурс')
    expect(container.querySelector('form')).not.toBeNull()
    expect(container.querySelector('#faq')).toBeNull()
  })
})
