/** Protects admin routes by requiring authentication and admin read permissions. */
export default defineNuxtRouteMiddleware(async () => {
  const { token, user, fetchMe, hasPermission } = useAuth();

  if (!token.value) {
    return navigateTo('/login');
  }

  if (!user.value) {
    await fetchMe();
  }

  if (!user.value) {
    return navigateTo('/login');
  }

  if (
    user.value.role?.name !== 'super-admin' &&
    !hasPermission('branch:read') &&
    !hasPermission('user:read') &&
    !hasPermission('role:read')
  ) {
    return navigateTo('/');
  }
});
