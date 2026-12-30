export const getCloudUser = () => ({ displayName: '观影者', avatarUrl: '', email: 'preview@example.invalid' })
export const refreshCloudUser = async () => getCloudUser()
// Keep ProfileDialog intact, but never submit form data or clear an account in Storybook.
async function offline() {
  throw new Error('组件预览不连接账号服务')
}
export const updateCloudProfile = offline
export const changeCloudPassword = offline
export const requestPasswordChangeCode = offline
export const logoutCloud = () => {}
