import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { UntrackedSkuNotice } from '@/features/inventory/untracked-sku-notice'
import { StatusTimeline } from '@/features/orders/status-timeline'
import type { StatusHistoryEntry } from '@/features/orders/api'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, search, children }: { to: string; search?: Record<string, unknown>; children?: ReactNode }) => (
    <a href={`${to}?${new URLSearchParams(search as Record<string, string>).toString()}`}>{children}</a>
  ),
}))

describe('UntrackedSkuNotice', () => {
  it('warns and links to receiving stock for that SKU', () => {
    render(<UntrackedSkuNotice skuId="SKU-9" />)
    expect(screen.getByRole('status')).toHaveTextContent('No inventory balance row exists for SKU SKU-9')
    expect(screen.getByRole('link', { name: 'Receive first stock' })).toHaveAttribute(
      'href',
      '/inventory?view=balances&page=1&page_size=20&sku_id=SKU-9',
    )
  })
})

describe('StatusTimeline', () => {
  const row = (patch: Partial<StatusHistoryEntry>): StatusHistoryEntry => ({
    from_status: 'pending',
    to_status: 'confirmed',
    actor_type: 'SYSTEM',
    command_id: 'c1',
    created_at: '2026-12-20T10:00:00Z',
    ...patch,
  })

  it('explains an empty history', () => {
    render(<StatusTimeline rows={[]} />)
    expect(screen.getByRole('status')).toHaveTextContent('No recorded transitions.')
  })

  it('lists transitions in words, with the operator, reason and note', () => {
    render(
      <StatusTimeline
        rows={[
          row({ command_id: 'c2', actor_type: 'OPERATOR', actor_id: 'ops-1', reason_code: 'NO_SIDE_EFFECTS', note: 'checked by hand', from_status: 'manual_review', to_status: 'cancelled' }),
          row({ command_id: 'c1', actor_type: 'USER' }),
        ]}
      />,
    )
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent(/manual_review.*changed to cancelled/)
    expect(screen.getAllByText('→')[0]).toHaveAttribute('aria-hidden')
    expect(items[0]).toHaveTextContent('NO_SIDE_EFFECTS')
    expect(items[0]).toHaveTextContent('by ops-1')
    expect(items[0]).toHaveTextContent('checked by hand')
    expect(items[1]).not.toHaveTextContent('by ')
  })
})
