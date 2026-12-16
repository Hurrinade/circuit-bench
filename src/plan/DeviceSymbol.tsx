import type { DeviceKind } from './model'

/**
 * Floor plan symbol centered on the origin, about one grid cell across.
 * Stroke and fill come from the parent's `stroke-*` and `fill-*` classes; the plan and the dock share it.
 */
export function DeviceSymbol({ kind }: { kind: DeviceKind }) {
  if (kind === 'junction') {
    return <g strokeWidth={0.075}><rect x={-0.36} y={-0.36} width={0.72} height={0.72} rx={0.08} /><circle r={0.09} className="fill-current" /></g>
  }
  if (kind === 'lamp') {
    return (
      <g strokeWidth={0.07}>
        <circle r={0.4} />
        <path d="M-.28 -.28L.28 .28M.28 -.28L-.28 .28" fill="none" />
      </g>
    )
  }
  if (kind === 'switch') {
    return (
      <g strokeWidth={0.07} fill="none">
        <circle cx={-0.2} cy={0.2} r={0.13} className="fill-current" stroke="none" />
        <path d="M-.2 .2L.24 -.24L.4 -.08" />
      </g>
    )
  }
  if (kind === 'outlet') {
    return (
      <g strokeWidth={0.07}>
        <path d="M-.38 .2A.38 .38 0 0 1 .38 .2Z" />
        <path d="M-.48 .2H.48M0 -.18V-.38" fill="none" />
      </g>
    )
  }
  return (
    <g strokeWidth={0.07}>
      <rect x={-0.42} y={-0.32} width={0.84} height={0.64} strokeDasharray=".12 .08" />
      <path d="M.05 -.22L-.12 .03H.05L-.04 .22" fill="none" />
    </g>
  )
}
