import { useRef, useState, type ChangeEvent } from 'react';
import { apiClient } from '../../services/api';
import { Button } from '../ui/Button';

type ImageUploadFieldProps = {
  label: string;
  value: string;
  onChange: (url: string) => void;
};

function uploadErrorMessage(error: unknown) {
  const requestError = error as { response?: { data?: { error?: { message?: string } } } };
  return requestError.response?.data?.error?.message || 'Image upload failed. You can enter an image URL instead.';
}

export function ImageUploadField({ label, value, onChange }: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');
    setUploading(true);
    try {
      const response = await apiClient.images.upload(file);
      onChange(response.data.data.image.url);
    } catch (requestError) {
      setError(uploadErrorMessage(requestError));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2 md:col-span-2">
      <span className="label">{label}</span>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          className="input flex-1"
          type="url"
          aria-label={`${label} URL`}
          placeholder="Paste an image URL or upload a file"
          value={value}
          onChange={event => onChange(event.target.value)}
        />
        <Button type="button" variant="outline" loading={uploading} onClick={() => inputRef.current?.click()}>
          Upload image
        </Button>
        <input ref={inputRef} className="sr-only" type="file" aria-label={`${label} file`} accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => void upload(event)} />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {value && <img src={value} alt="Selected upload preview" className="h-24 w-24 rounded-lg border border-secondary-200 bg-secondary-50 object-cover" />}
      <p className="text-xs text-secondary-500">JPEG, PNG, WebP, or GIF. The API enforces the configured size limit.</p>
    </div>
  );
}
