import ResourceFormPage from '../ResourceFormPage'
import type { ManagerRoute } from '../managerRoute'

const route: ManagerRoute = {
  /** Метод, сопоставляющий адрес создания или редактирования ресурса */
  matches(pathname) {
    if (pathname === '/manager/resources/new') return true
    const match = pathname.match(/^\/manager\/resources\/([1-9]\d*)\/edit$/)
    return match !== null && Number.isSafeInteger(Number(match[1]))
  },
  Page: ResourceFormPage,
}

export default route
