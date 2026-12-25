/** Protects admin routes by requiring authentication, admin access, and optional per-route permissions. */
export default defineNuxtRouteMiddleware(async (to) => {
  const { token, user, isAdmin, fetchMe, hasPermission } = useAuth();

  if (!token.value) {
    return navigateTo('/login');
  }

  if (!user.value) {
    await fetchMe();
  }

  if (!user.value) {
    return navigateTo('/login');
  }

  if (!isAdmin.value) {
    return navigateTo('/');
  }

  const requiredPermission = to.meta.permission as
    | string
    | string[]
    | undefined;
  if (requiredPermission) {
    const keys = Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission];
    const hasAll = keys.every((key) => hasPermission(key));
    if (!hasAll) {
      return navigateTo('/admin', { replace: true });
    }
  }
});
