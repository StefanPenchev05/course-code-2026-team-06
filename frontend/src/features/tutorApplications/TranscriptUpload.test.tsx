import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TranscriptUpload } from './TranscriptUpload';
it('rejects empty, excessive and multiple files, accepts replacement and removal', async () => {
  const change = vi.fn();
  const file = new File(['PDF'], 'transcript.pdf', { type: 'application/pdf' });
  const view = render(<TranscriptUpload limit={8} disabled={false} file={null} onChange={change} />);
  const input = screen.getByLabelText('Academic transcript');
  fireEvent.drop(input, { dataTransfer: { files: [file, file] } });
  expect(change).toHaveBeenLastCalledWith(null, 'Choose exactly one transcript.');
  for (const [contents, error] of [
    ['', 'This file is empty.'],
    ['123456789', 'Choose a PDF'],
  ] as const) {
    fireEvent.drop(input, { dataTransfer: { files: [new File([contents], 'one.pdf', { type: 'application/pdf' })] } });
    expect(change).toHaveBeenLastCalledWith(null, expect.stringContaining(error));
  }
  fireEvent.drop(input, { dataTransfer: { files: [new File(['sample'], 'grades.txt', { type: 'text/plain' })] } });
  expect(change).toHaveBeenLastCalledWith(null, 'Choose a PDF document.');
  await userEvent.upload(input, file);
  expect(change).toHaveBeenLastCalledWith(file, undefined);
  view.rerender(<TranscriptUpload limit={8} disabled={false} file={file} onChange={change} />);
  expect(screen.getByText(/transcript.pdf/)).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: 'Remove file' }));
  expect(change).toHaveBeenLastCalledWith(null);
});
