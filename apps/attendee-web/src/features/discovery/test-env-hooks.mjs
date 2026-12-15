export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.format === 'module' && url.includes('/apps/shared/') && result.source) {
    const source = String(result.source).replace(/import\.meta\.env\b/g, '(import.meta.env ?? {})');
    return { ...result, source };
  }
  return result;
}
