import type { ApiResponse, AuthUser } from '~/types/auth';

interface AuthPayload {
  accessToken: string;
  user: AuthUser;
}

const REMEMBER_ME_MAX_AGE = 60 * 60 * 24 * 7;

/** Manages authentication state, cookie token, and permission checks. */
export const useAuth = () => {
  const api = useApi();
  const token = useCookie<string | null>('coffe_pos_token', {
    default: () => null,
    sameSite: 'lax',
    maxAge: REMEMBER_ME_MAX_AGE,
  });
  const user = useState<AuthUser | null>('auth_user', () => null);

  /** Signs in with email and password and stores the session or 7-day cookie token. */
  async function login(email: string, password: string, rememberMe = true) {
    const res = await api<ApiResponse<AuthPayload>>('/auth/login', {
      method: 'POST',
      body: { email, password, rememberMe },
    });
    if (rememberMe) {
      token.value = res.data.accessToken;
    } else {
      const sessionToken = useCookie<string | null>('coffe_pos_token', {
        default: () => null,
        sameSite: 'lax',
      });
      sessionToken.value = res.data.accessToken;
    }
    user.value = res.data.user;
    return res.data.user;
  }

  /** Registers a new staff user and stores the returned token. */
  async function register(
    name: string,
    email: string,
    password: string,
    phone?: string,
  ) {
    const res = await api<ApiResponse<AuthPayload>>('/auth/register', {
      method: 'POST',
      body: {
        name,
        email,
        password,
        ...(phone?.trim() ? { phone: phone.trim() } : {}),
      },
    });
    token.value = res.data.accessToken;
    user.value = res.data.user;
    return res.data.user;
  }

  /** Fetches the current authenticated user and permissions from /auth/me. */
  async function fetchMe() {
    if (!token.value) {
      user.value = null;
      return null;
    }
    try {
      const res = await api<ApiResponse<AuthUser>>('/auth/me', {
        headers: { Authorization: `Bearer ${token.value}` },
      });
      user.value = res.data;
      return res.data;
    } catch {
      token.value = null;
      user.value = null;
      return null;
    }
  }

  /** Clears the auth cookie and in-memory user state. */
  function logout() {
    token.value = null;
    user.value = null;
  }

  /** Signs in as a target user using a short-lived server-signed impersonation JWT. */
  async function impersonate(userId: string) {
    const res = await api<ApiResponse<AuthPayload>>(
      `/auth/impersonate/${userId}`,
      { method: 'POST' },
    );
    token.value = res.data.accessToken;
    user.value = res.data.user;
    return res.data.user;
  }

  /** Exits an active impersonation session and restores the original admin JWT. */
  async function exitImpersonation() {
    const res = await api<ApiResponse<AuthPayload>>('/auth/impersonate/exit', {
      method: 'POST',
    });
    token.value = res.data.accessToken;
    user.value = res.data.user;
    return res.data.user;
  }

  const isImpersonating = computed(() => Boolean(user.value?.impersonatedBy));

  /** Checks whether the current user holds the given permission key. */
  function hasPermission(key: string) {
    if (user.value?.role?.name === 'super-admin') {
      return true;
    }
    return user.value?.permissions?.includes(key) ?? false;
  }

  const isAdmin = computed(
    () =>
      user.value?.role?.name === 'super-admin' ||
      hasPermission('branch:read') ||
      hasPermission('user:read') ||
      hasPermission('role:read'),
  );

  /** Returns the post-login landing route based on the user's permissions. */
  function getDefaultRoute() {
    if (isAdmin.value) {
      return '/admin';
    }
    return '/';
  }

  return {
    token,
    user,
    isAdmin,
    isImpersonating,
    login,
    register,
    fetchMe,
    logout,
    impersonate,
    exitImpersonation,
    hasPermission,
    getDefaultRoute,
  };
};
