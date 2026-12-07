// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../services/api';
import { ImageUploadField } from './ImageUploadField';

vi.mock('../../services/api', () => ({
  apiClient: { images: { upload: vi.fn() } },
}));

describe('ImageUploadField', () => {
  afterEach(() => vi.clearAllMocks());

  it('uploads an image and displays the returned public URL', async () => {
    vi.mocked(apiClient.images.upload).mockResolvedValue({
      data: { data: { image: { id: 'image-id', url: 'https://api.example.com/uploads/image.png', mimeType: 'image/png', size: 8 } } },
    } as never);
    const onChange = vi.fn();
    render(<ImageUploadField label="Product image" value="" onChange={onChange} />);
    const file = new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' });

    fireEvent.change(screen.getByLabelText('Product image file'), { target: { files: [file] } });

    await waitFor(() => expect(apiClient.images.upload).toHaveBeenCalledWith(file));
    expect(onChange).toHaveBeenCalledWith('https://api.example.com/uploads/image.png');
  });
});
