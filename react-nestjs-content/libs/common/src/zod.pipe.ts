import type { PipeTransform } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { ZodTypeAny, z } from 'zod';
import { bizError } from './errors';

/**
 * zod 校验管道：校验并转换参数，失败时抛出统一 90001 错误。
 */
@Injectable()
export class ZodValidationPipe implements PipeTransform {
  /**
   * @param schema zod 模式
   */
  constructor(private readonly schema: ZodTypeAny) {}

  /**
   * @param value 原始入参
   * @returns 校验后的数据
   */
  transform(value: unknown): z.infer<ZodTypeAny> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw bizError.validation({
        issues: result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }
    return result.data;
  }
}

/**
 * 快捷构造一个 zod 管道实例（用于 @Body/@Query 参数装饰器）。
 * @param schema zod 模式
 */
export function zodPipe(schema: ZodTypeAny): ZodValidationPipe {
  return new ZodValidationPipe(schema);
}
