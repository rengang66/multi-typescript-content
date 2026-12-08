import { useCallback } from 'react';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import type { ApiError } from '../api/http';

/**
 * 把接口错误（code + messageKey + args）翻译成可读提示。
 * @returns showError 函数
 */
export function useApiError(): (error: unknown) => void {
  const { t } = useTranslation();
  const { message } = App.useApp();

  return useCallback(
    (error: unknown) => {
      const apiError = error as ApiError;
      if (apiError && typeof apiError.messageKey === 'string') {
        const text = t(apiError.messageKey, {
          ...(apiError.data?.args ?? {}),
          defaultValue: apiError.messageKey,
        });
        message.error(String(text));
        return;
      }
      message.error(t('error.common.internal'));
    },
    [message, t],
  );
}
