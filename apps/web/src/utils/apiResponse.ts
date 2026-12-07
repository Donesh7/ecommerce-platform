export interface ApiResponseBody {
  success?: boolean;
  data?: any;
  error?: { message?: string };
}

/** Read an API response without leaking a JSON parser error for empty or HTML responses. */
export async function readApiResponse(response: Pick<Response, 'ok' | 'status' | 'text'>): Promise<ApiResponseBody> {
  const rawBody = await response.text();
  if (!rawBody.trim()) {
    return {
      success: false,
      error: {
        message: response.ok
          ? 'The server returned an empty response. Please try again.'
          : `The server is unavailable (HTTP ${response.status}). Please try again shortly.`,
      },
    };
  }

  try {
    const body: unknown = JSON.parse(rawBody);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid API response');
    return body as ApiResponseBody;
  } catch {
    return {
      success: false,
      error: {
        message: response.ok
          ? 'The server returned an invalid response. Please try again.'
          : `The server is unavailable (HTTP ${response.status}). Please try again shortly.`,
      },
    };
  }
}
