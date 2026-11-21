declare module 'virtual:finweave-wire-validators' {
  type ValidateFunction = import('ajv').ValidateFunction;
  export const revision: string;
  export const operations: Readonly<Partial<Record<string, { route: string; unscoped: boolean; mutates: boolean }>>>;
  export const errorCodes: readonly string[];
  export const validateError: ValidateFunction;
  export const loadValidators: Readonly<Partial<Record<string, () => Promise<Record<string, ValidateFunction>>>>>;
}
