import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { StatusChips, formatMinor } from '@/lib/format'
import { cn } from '@/lib/utils'

describe('formatMinor', () => {
  it('turns minor units into a currency string', () => {
    expect(formatMinor(199990)).toBe('$1,999.90')
    expect(formatMinor(5, 'EUR')).toBe('€0.05')
  })
})

describe('StatusChips', () => {
  it('offers "all" first, marks the current value and reports a choice', async () => {
    const onChange = vi.fn()
    render(<StatusChips options={['open', 'closed'] as const} value="open" onChange={onChange} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(['all', 'open', 'closed'])
    expect(screen.getByRole('button', { name: 'open' })).toHaveClass('bg-secondary')
    expect(screen.getByRole('button', { name: 'all' })).not.toHaveClass('bg-secondary')

    await userEvent.click(screen.getByRole('button', { name: 'all' }))
    expect(onChange).toHaveBeenLastCalledWith(undefined)
    await userEvent.click(screen.getByRole('button', { name: 'closed' }))
    expect(onChange).toHaveBeenLastCalledWith('closed')
  })
})

describe('cn', () => {
  it('lets the later Tailwind class win', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4')
  })
})
