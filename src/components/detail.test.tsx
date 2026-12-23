import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DetailHeader, DetailStates, Field, FieldGrid } from '@/components/detail'
import { ApiError } from '@/lib/api'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, className }: { to: string; children?: ReactNode; className?: string }) => (
    <a href={to} className={className}>{children}</a>
  ),
}))

describe('DetailHeader', () => {
  it('links back to the list and shows the title, badge and actions', () => {
    render(<DetailHeader backTo="/orders" backLabel="Orders" title="Order 42" badge={<span>open</span>} actions={<button>Resolve</button>} />)
    expect(screen.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/orders')
    expect(screen.getByRole('heading', { name: 'Order 42' })).toBeInTheDocument()
    expect(screen.getByText('open')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeInTheDocument()
  })

  it('renders without actions', () => {
    render(<DetailHeader backTo="/" backLabel="Back" title="T" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('DetailStates', () => {
  const body = <p>record body</p>

  it('shows a busy skeleton while pending', () => {
    const { container } = render(<DetailStates isPending error={null} notFoundMessage="gone">{body}</DetailStates>)
    expect(container.querySelector('[aria-busy]')).toBeInTheDocument()
    expect(screen.queryByText('record body')).not.toBeInTheDocument()
  })

  it('says not found on a 404', () => {
    render(<DetailStates isPending={false} error={new ApiError(404, 'NOT_FOUND', 'x')} notFoundMessage="No such order.">{body}</DetailStates>)
    expect(screen.getByText('No such order.')).toBeInTheDocument()
  })

  it('shows the service error, or a generic one, never a fabricated record', () => {
    const { rerender } = render(
      <DetailStates isPending={false} error={new ApiError(503, 'UNAVAILABLE', 'order-service is down')} notFoundMessage="">{body}</DetailStates>,
    )
    expect(screen.getByText('order-service is down')).toBeInTheDocument()
    rerender(<DetailStates isPending={false} error={new Error('x')} notFoundMessage="">{body}</DetailStates>)
    expect(screen.getByText('The owning service did not answer.')).toBeInTheDocument()
    expect(screen.queryByText('record body')).not.toBeInTheDocument()
  })

  it('renders the record on data', () => {
    render(<DetailStates isPending={false} error={null} notFoundMessage="">{body}</DetailStates>)
    expect(screen.getByText('record body')).toBeInTheDocument()
  })
})

describe('FieldGrid and Field', () => {
  it('pairs labels with values and dashes a missing one', () => {
    render(
      <FieldGrid>
        <Field label="Status">open</Field>
        <Field label="Carrier">{undefined}</Field>
      </FieldGrid>,
    )
    expect(screen.getByText('Status').nextElementSibling).toHaveTextContent('open')
    expect(screen.getByText('Carrier').nextElementSibling).toHaveTextContent('—')
  })
})
