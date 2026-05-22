import type { WithdrawalTiming } from './withdrawalApi'

function fmtConfig(sec: number | null): string {
  if (sec === null) return '—'
  if (sec === 0) return '0 (immediate)'
  if (sec < 120) return `${sec}s`
  return `${sec}s (${Math.round(sec / 60)}m)`
}

function fmtRemaining(sec: number | null): string {
  if (sec === null) return '—'
  if (sec <= 0) return 'ready'
  if (sec < 120) return `~${sec}s`
  return `~${Math.ceil(sec / 60)}m`
}

const STATE_LABEL: Record<string, string> = {
  done: 'Done',
  active: 'Action now',
  waiting: 'Waiting',
  'n/a': '—',
}

export function WithdrawTimingTable({ timing }: { timing: WithdrawalTiming }) {
  return (
    <div className="timing-block">
      <p className="muted small">
        Delays read from L1 portal <code>{timing.portal.address.slice(0, 10)}…</code> at{' '}
        {timing.l1Timestamp} (L1 unix time). Mine L1 blocks on regtest so clocks advance.
      </p>
      <table className="timing-table">
        <thead>
          <tr>
            <th>Stage</th>
            <th>Config (chain)</th>
            <th>Est. remaining</th>
            <th>State</th>
          </tr>
        </thead>
        <tbody>
          {timing.stages.map((s) => (
            <tr key={s.id} className={`timing-row timing-${s.state}`}>
              <td>{s.label}</td>
              <td>{fmtConfig(s.configSeconds)}</td>
              <td>{fmtRemaining(s.remainingSeconds)}</td>
              <td>{STATE_LABEL[s.state] ?? s.state}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className="timing-cast">
        <summary className="muted small">Query delays with cast</summary>
        <ul className="cast-list">
          {Object.entries(timing.cast).map(([k, cmd]) => (
            <li key={k}>
              <code>{cmd}</code>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
