import type { ComponentType } from 'react'

export interface ManagerRoute {
  matches: (pathname: string) => boolean
  Page: ComponentType
}
