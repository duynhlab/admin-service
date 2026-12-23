import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AuditTimeline } from '@/features/catalog/audit-timeline'
import type { AuditRow } from '@/features/catalog/api'
import { ExternalTruths } from '@/features/orders/external-truths'
import type { OrderCase } from '@/features/orders/api'

describe('AuditTimeline', () => {
  const row = (patch: Partial<AuditRow>): AuditRow => ({
    id: 1,
    action: 'UPDATE',
    actor_sub: 'ops-1',
    reason: '',
    changed_fields: null,
    version_before: 1,
    version_after: 2,
    created_at: '2026-12-20T10:00:00Z',
    ...patch,
  })

  it('explains an empty trail', () => {
    render(<AuditTimeline rows={[]} />)
    expect(screen.getByRole('status')).toHaveTextContent('No recorded changes.')
  })

  it('shows an edit as before and after, with versions and the reason', () => {
    render(
      <AuditTimeline
        rows={[row({ reason: 'price fix', changed_fields: { price: { before: 20, after: 25 }, description: { before: '', after: 'new' } } })]}
      />,
    )
    const item = screen.getByRole('listitem')
    expect(item).toHaveTextContent('v1 → v2')
    expect(item).toHaveTextContent('by ops-1 — price fix')
    const price = screen.getByText('price').nextElementSibling as HTMLElement
    expect(within(price).getByText('20')).toHaveClass('line-through')
    expect(price).toHaveTextContent(/changed to\s*25/)
    expect(screen.getByText('description').nextElementSibling).toHaveTextContent(/—.*new/)
  })

  it('shows a creation as the values it was born with', () => {
    render(
      <AuditTimeline
        rows={[row({ action: 'CREATE', version_before: null, version_after: 1, changed_fields: { name: 'Lamp', tags: ['a'], note: null } })]}
      />,
    )
    const item = screen.getByRole('listitem')
    expect(item).toHaveTextContent('v1')
    expect(item).not.toHaveTextContent('→ v')
    expect(screen.getByText('Lamp')).toBeInTheDocument()
    expect(screen.getByText('["a"]')).toBeInTheDocument()
    expect(screen.getByText('note').nextElementSibling).toHaveTextContent('—')
  })

  it('skips empty field sets and missing versions', () => {
    render(<AuditTimeline rows={[row({ action: 'ARCHIVE', version_before: null, version_after: null, changed_fields: {} })]} />)
    expect(screen.getByRole('listitem')).not.toHaveTextContent(/v\d/)
    expect(screen.queryByRole('term')).not.toBeInTheDocument()
  })
})

describe('ExternalTruths', () => {
  const order = (patch: Partial<OrderCase>): OrderCase => ({
    id: '42',
    user_id: 'u',
    status: 'manual_review',
    items: null,
    subtotal: 0,
    shipping: 0,
    tax: 0,
    discount: 0,
    total: 0,
    created_at: '',
    version: 1,
    status_history: [],
    ...patch,
  })

  it('shows what each outside service holds', () => {
    render(
      <ExternalTruths
        order={order({
          payment: { status: 'captured', amount: 25, refunded: 5, currency: 'usd', decline_code: 'insufficient_funds' },
          inventory: { status: 'committed' },
          shipment: { id: 1, order_id: 42, tracking_number: 'TRK1', carrier: 'UPS', status: 'in_transit', created_at: '', updated_at: '' },
          processing: { stage: 'payment', last_step: 'capture', last_error_code: 'TIMEOUT', updated_at: '' },
        })}
      />,
    )
    expect(screen.getByText('Charged').nextElementSibling).toHaveTextContent('25.00 USD')
    expect(screen.getByText('Refunded').nextElementSibling).toHaveTextContent('5.00 USD')
    expect(screen.getByText('insufficient_funds')).toBeInTheDocument()
    expect(screen.getByText('committed')).toBeInTheDocument()
    expect(screen.getByText('TRK1')).toBeInTheDocument()
    expect(screen.getByText('UPS')).toBeInTheDocument()
    expect(screen.getByText('TIMEOUT')).toBeInTheDocument()
    expect(screen.queryByText('unavailable')).not.toBeInTheDocument()
  })

  it('tells "none" apart from "did not answer"', () => {
    render(<ExternalTruths order={order({ degraded: ['payment', 'shipment'] })} />)
    expect(screen.getAllByText('unavailable')).toHaveLength(2)
    expect(screen.getAllByText(/The service did not answer/)).toHaveLength(2)
    expect(screen.getByText(/No reservation/)).toBeInTheDocument()
    expect(screen.getByText(/No projection row/)).toBeInTheDocument()
    expect(screen.queryByText('No payment for this order.')).not.toBeInTheDocument()
  })

  it('states each absence plainly, and a payment without refunds as zero', () => {
    const { rerender } = render(<ExternalTruths order={order({})} />)
    expect(screen.getByText('No payment for this order.')).toBeInTheDocument()
    expect(screen.getByText('No shipment was created.')).toBeInTheDocument()

    rerender(
      <ExternalTruths
        order={order({
          payment: { status: 'authorized', amount: 10, currency: 'usd' },
          shipment: { id: 1, order_id: 42, tracking_number: 'T', status: 'pending', created_at: '', updated_at: '' },
          processing: { stage: 'done', updated_at: '' },
        })}
      />,
    )
    expect(screen.getByText('Refunded').nextElementSibling).toHaveTextContent('0.00 USD')
    expect(screen.queryByText('Carrier')).not.toBeInTheDocument()
    expect(screen.queryByText('Last step')).not.toBeInTheDocument()
  })
})
