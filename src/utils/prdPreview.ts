export const PRD_PREVIEW_PARAM = 'prdPreview';
export const PRD_PREVIEW_PREFIX = '/prd-preview';

export function isPrdPreviewSearch(search = '') {
  return new URLSearchParams(search).get(PRD_PREVIEW_PARAM) === '1';
}

export function isPrdPreviewPath(pathname = '') {
  return pathname.startsWith(PRD_PREVIEW_PREFIX);
}

export function isPrdPreviewLocation(pathname = '', search = '') {
  return isPrdPreviewPath(pathname) || isPrdPreviewSearch(search);
}

export function buildPrdPreviewUrl(pathname: string) {
  return `${PRD_PREVIEW_PREFIX}${pathname}`;
}
