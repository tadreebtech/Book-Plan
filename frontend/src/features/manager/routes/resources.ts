import ResourceListPage from '../ResourceListPage'
import type { ManagerRoute } from '../managerRoute'

const route: ManagerRoute = {
  /** Метод, сопоставляющий адрес списка собственных ресурсов */
  matches(pathname) {
    return pathname === '/manager/resources'
  },
  Page: ResourceListPage,
}

export default route
