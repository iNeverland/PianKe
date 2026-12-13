// PocketBase 在断网或请求失败时可能只提供通用英文错误，保留服务端的具体提示。
export function feedbackMessage(message: string) {
  if (/^(?:failed to fetch|network error|networkerror when attempting to fetch resource)\.?$/i.test(message)) {
    return '网络连接失败，请检查网络后重试';
  }
  if (/^something went wrong\.?$/i.test(message)) return '请求失败，请检查网络或稍后重试';
  if (message === 'Failed to authenticate.') return '邮箱或密码错误';
  return message;
}
