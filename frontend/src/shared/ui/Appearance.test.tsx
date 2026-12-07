import { render, screen, fireEvent } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Appearance } from './Appearance';

afterEach(() => {
  delete document.documentElement.dataset.theme;
  localStorage.removeItem('tutti.appearance');
});
it('pins a theme locally and releases the override when following the OS', () => {
  render(<Appearance />);
  const control = screen.getByLabelText('Appearance');
  fireEvent.change(control, { target: { value: 'dark' } });
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(localStorage.getItem('tutti.appearance')).toBe('dark');
  fireEvent.change(control, { target: { value: 'system' } });
  expect(document.documentElement.dataset.theme).toBeUndefined();
});
