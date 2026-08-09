// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchField } from './SearchField';

afterEach(cleanup);

describe('SearchField', () => {
  it('carries the required ariaLabel on the input', () => {
    render(<SearchField value="" onChange={() => {}} ariaLabel="Search places" />);
    expect(screen.getByRole('searchbox', { name: 'Search places' })).not.toBeNull();
  });

  it('calls onChange with the new value when typing', () => {
    const onChange = vi.fn();
    render(<SearchField value="" onChange={onChange} ariaLabel="Search places" />);

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search places' }), {
      target: { value: 'paris' },
    });

    expect(onChange).toHaveBeenCalledWith('paris');
  });

  it('hides the clear button when value is empty', () => {
    render(<SearchField value="" onChange={() => {}} onClear={() => {}} ariaLabel="Search places" />);
    expect(screen.queryByRole('button', { name: /clear search/i })).toBeNull();
  });

  it('shows the clear button and calls onClear when value is non-empty', () => {
    const onClear = vi.fn();
    render(<SearchField value="paris" onChange={() => {}} onClear={onClear} ariaLabel="Search places" />);

    const clearButton = screen.getByRole('button', { name: /clear search/i });
    fireEvent.click(clearButton);

    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('hides the clear button when value is non-empty but onClear is not given', () => {
    render(<SearchField value="paris" onChange={() => {}} ariaLabel="Search places" />);
    expect(screen.queryByRole('button', { name: /clear search/i })).toBeNull();
  });
});
