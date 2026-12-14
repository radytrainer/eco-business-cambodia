import { applyDecorators, BadRequestException, Body, PipeTransform, Query } from '@nestjs/common';
import { ApiBody, ApiQuery } from '@nestjs/swagger';
import { z, ZodType } from 'zod';

export class ZodValidationPipe<T extends ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}
  transform(value: unknown): z.output<T> {
    const r = this.schema.safeParse(value ?? {});
    if (!r.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    return r.data;
  }
}

function jsonSchema(schema: ZodType) {
  try {
    return z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
  } catch {
    return { type: 'object' };
  }
}

/** Validated body + Swagger docs generated from the shared Zod schema. */
export const ZBody = <T extends ZodType>(schema: T) => Body(new ZodValidationPipe(schema));
export const ZQuery = <T extends ZodType>(schema: T) => Query(new ZodValidationPipe(schema));

/** Method decorator documenting a body schema. */
export const ApiZodBody = (schema: ZodType) => applyDecorators(ApiBody({ schema: jsonSchema(schema) as never }));
/** Method decorator documenting query params from a Zod object schema. */
export function ApiZodQuery(schema: ZodType) {
  const js = jsonSchema(schema) as { properties?: Record<string, Record<string, unknown>>; required?: string[] };
  const decorators = Object.entries(js.properties ?? {}).map(([name, s]) =>
    ApiQuery({ name, required: (js.required ?? []).includes(name) && s.default === undefined, schema: s as never }),
  );
  return applyDecorators(...decorators);
}
