import * as React from 'react'
import { cn } from '@/lib/utils'

/** 表单标签 */
export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('text-sm font-medium leading-none', className)} {...props} />
}
