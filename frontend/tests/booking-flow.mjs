import assert from 'node:assert/strict'
import { createServer } from 'vite'
// Запускается только для временного Django live_server из backend/integration.
const backend = new URL(process.env.VITE_API_PROXY_TARGET)
assert.ok(['localhost', '127.0.0.1'].includes(backend.hostname))
const vite = await createServer({ server: { host: '127.0.0.1', port: 0, open: false, hmr: false } })
await vite.listen()
try {
  const origin = 'http://127.0.0.1:' + vite.httpServer.address().port
  // Node не хранит cookies между запросами. Клиенту доступен только csrftoken.
  const cookies = new Map()
  const request = globalThis.fetch
  globalThis.window = new EventTarget()
  globalThis.document = {
    get cookie() {
      return 'csrftoken=' + (cookies.get('csrftoken') || '')
    },
  }
  globalThis.fetch = async (path, options) => {
    const headers = new Headers(options.headers)
    headers.set('Origin', origin)
    headers.set('Cookie', [...cookies].map(([key, value]) => key + '=' + value).join('; '))
    const result = await request(origin + path, { ...options, headers })
    for (const entry of result.headers.getSetCookie()) {
      const pair = entry.split(';')[0]
      cookies.set(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1))
    }
    console.log(options.method || 'GET', path.split('?')[0], result.status)
    return result
  }
  const services = async (name) => vite.ssrLoadModule('/src/services/' + name + '.ts')
  const { apiRequest } = await services('api')
  const auth = await services('session')
  const client = await services('clientBookings')
  const manager = await services('managerBookings')
  const resources = await services('managerResources')
  const availability = await services('managerAvailability')
  const calendar = await services('managerCalendar')
  const signal = new AbortController().signal
  assert.equal(await auth.currentUser(), null)
  const password = 'sample-string-for-qa'
  const owner = { username: 'roomowner', password }
  const admin = { username: 'admin', password }
  const credentials = { username: 'reader', password }
  const signup = (fields) =>
    auth.signIn({
      ...fields,
      email: fields.username + '@example.org',
      first_name: 'Иван',
      last_name: 'Зимин',
      password_confirm: password,
    })
  const pending = await signup(owner)
  assert.equal(pending.role, 'CLIENT')
  assert.equal((await client.searchListings(new URLSearchParams(), signal)).count, 0)
  await auth.signOut()
  assert.equal((await auth.signIn(admin)).role, 'ADMIN')
  await apiRequest('/admin/users/' + pending.id + '/role/', {
    method: 'PATCH',
    body: JSON.stringify({ role: 'MANAGER' }),
  })
  const category = await apiRequest('/admin/categories/', {
    method: 'POST',
    body: JSON.stringify({ name: 'Залы', slug: 'rooms' }),
  })
  await auth.signOut()
  assert.equal((await auth.signIn(owner)).role, 'MANAGER')
  const categories = await resources.managerCategories(signal)
  assert.deepEqual(categories, [{ id: category.id, name: category.name }])
  const draft = await resources.createManagerResource({
    name: 'Аудитория 101',
    kind: 'UNIVERSITY_ROOM',
    category: categories[0].id,
    price: '500.50',
    capacity: 10,
  })
  assert.equal(draft.category_name, 'Залы')
  assert.equal(draft.moderation_status, 'PENDING')
  const tomorrow = new Date(Date.now() + 86400000)
  tomorrow.setUTCHours(9, 0, 0, 0)
  const schedule = [
    { weekday: (tomorrow.getUTCDay() + 6) % 7, start_time: '10:00:00', end_time: '17:00:00' },
  ]
  await availability.saveResourceSchedule(draft.id, schedule)
  assert.deepEqual(await availability.resourceSchedule(draft.id), schedule)
  const filters = new URLSearchParams({ search: '101', category: 'UNIVERSITY_ROOM' })
  assert.equal((await client.searchListings(filters, signal)).count, 0)
  await auth.signOut()
  await auth.signIn(admin)
  await apiRequest('/admin/listings/' + draft.id + '/approve/', { method: 'POST' })
  await auth.signOut()
  assert.equal((await signup(credentials)).role, 'CLIENT')
  const result = await client.searchListings(filters, signal)
  assert.equal(result.count, 1)
  const resource = result.results[0].id
  assert.equal(resource, draft.id)
  const start = tomorrow.toISOString()
  const end = new Date(tomorrow.getTime() + 3600000).toISOString()
  const fields = { resource, start_at: start, end_at: end, guests: 2 }
  const booking = await client.createBooking(fields)
  await auth.signOut()
  assert.equal(await auth.currentUser(), null)
  await auth.signIn(owner)
  const incoming = await manager.incomingBookings(
    { resource_id: String(resource), status: 'CONFIRMED', date_from: '', date_to: '' },
    1,
    signal,
  )
  assert.equal(incoming.results[0].id, booking.id)
  assert.equal((await calendar.calendarEvents({ start, end }, resource, signal))[0].id, booking.id)
  await manager.cancelIncomingBooking(booking.id)
  await availability.createResourceBlock(resource, {
    start_at: start,
    end_at: end,
    reason: 'Санитарный день',
  })
  const blocks = await availability.resourceBlocks(resource, signal)
  assert.equal(blocks.length, 1)
  await auth.signOut()
  await auth.signIn(credentials)
  assert.equal((await client.myBookings(signal))[0].status, 'CANCELLED')
  await assert.rejects(client.createBooking(fields), { code: 'RESOURCE_UNAVAILABLE' })
  await auth.signOut()
  await auth.signIn(owner)
  await availability.deleteResourceBlock(resource, blocks[0].id)
  await auth.signOut()
  await auth.signIn(credentials)
  const reopened = await client.createBooking(fields)
  assert.equal((await client.cancelBooking(reopened.id)).status, 'CANCELLED')
  await auth.signOut()
} finally {
  await vite.close()
}
