window.readApiJson = async response => {
  const contentType = response.headers.get('content-type')?.toLowerCase() || '';
  const responseText = await response.text();

  if (!contentType.includes('application/json')) {
    const isHtml = /^\s*(?:<!doctype\s+html|<html\b)/i.test(responseText);
    throw new Error(isHtml
      ? 'The API returned an HTML page. Static servers cannot run ColorLife API routes; start the app with "npm run dev".'
      : `The API returned a non-JSON response (HTTP ${response.status}). Start the app with "npm run dev".`);
  }

  try {
    return responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error(`The API returned invalid JSON (HTTP ${response.status}).`);
  }
};
