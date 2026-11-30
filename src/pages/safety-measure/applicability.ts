export const applicabilityOptions = ['涉及', '不涉及'] as const;
export type ApplicabilityOption = (typeof applicabilityOptions)[number];

export function defaultSignerApplicability(
  name?: string,
): ApplicabilityOption[] {
  return name?.trim() === '确认人' ? [...applicabilityOptions] : ['涉及'];
}

export function appliesTo(
  options: ApplicabilityOption[] | undefined,
  name: string | undefined,
  selected: '' | ApplicabilityOption,
): boolean {
  return (
    !!selected &&
    (options ?? defaultSignerApplicability(name)).includes(selected)
  );
}
