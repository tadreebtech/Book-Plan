import SchedulePage from '../SchedulePage'
import type { ManagerRoute } from '../managerRoute'

const route: ManagerRoute = {
  /** Метод, сопоставляющий адрес расписания собственного ресурса */
  matches(pathname) {
    const match = pathname.match(/^\/manager\/resources\/([1-9]\d*)\/schedule$/)
    return match !== null && Number.isSafeInteger(Number(match[1]))
  },
  Page: SchedulePage,
}

export default route
