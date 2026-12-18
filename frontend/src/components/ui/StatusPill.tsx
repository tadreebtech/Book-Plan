import { statuses } from '../../features/manager/bookings/statuses'
import './StatusPill.css'

export default function StatusPill({ status }: { status: keyof typeof statuses }) {
  return (
    <span className="pill" data-status={status}>
      {statuses[status]}
    </span>
  )
}
