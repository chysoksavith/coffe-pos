import type {
  ActiveBranchOption,
  ApiResponse,
  AuthUser,
  LoginChallengePayload,
  LoginResponsePayload,
} from '~/types/auth';

interface AuthPayload {
  accessToken: string;
  user: AuthUser;
}

const REMEMBER_ME_MAX_AGE = 60 * 60 * 24 * 7;

/** Manages authentication state, cookie token, session revocation, and permission checks. */
export const useAuth = () => {
  const api = useApi();
  const isSecure = !import.meta.dev;
  const token = useCookie<string | null>('coffe_pos_token', {
    default: () => null,
    sameSite: 'lax',
    secure: isSecure,
  });
  const rememberSession = useCookie<boolean>('coffe_pos_remember', {
    default: () => false,
    sameSite: 'lax',
    secure: isSecure,
  });
  const user = useState<AuthUser | null>('auth_user', () => null);
  const activeBranches = useState<ActiveBranchOption[]>(
    'active_branches',
    () => [],
  );
  const activeBranchCookie = useCookie<string | null>('coffe_pos_branch_id', {
    default: () => null,
    sameSite: 'lax',
    secure: isSecure,
  });
  const persistentTokenCookie = useCookie<string | null>('coffe_pos_token', {
    default: () => null,
    sameSite: 'lax',
    secure: isSecure,
    maxAge: REMEMBER_ME_MAX_AGE,
  });
  const sessionTokenCookie = useCookie<string | null>('coffe_pos_token', {
    default: () => null,
    sameSite: 'lax',
    secure: isSecure,
  });

  /** Writes the auth cookie with either 7-day persistence or session-only lifetime. */
  function writeAuthToken(accessToken: string | null, persistent?: boolean) {
    const usePersistent = persistent ?? rememberSession.value;
    if (accessToken === null) {
      token.value = null;
      rememberSession.value = false;
      return;
    }

    rememberSession.value = usePersistent;
    if (usePersistent) {
      persistentTokenCookie.value = accessToken;
    } else {
      sessionTokenCookie.value = accessToken;
    }
    token.value = accessToken;
  }

  /** Resets cached branch switcher state so cross-user branch data never leaks. */
  function resetBranchState() {
    activeBranches.value = [];
    activeBranchCookie.value = null;
  }

  /** Signs in with email and password; returns a 2FA challenge when enabled or stores the JWT directly. */
  async function login(
    email: string,
    password: string,
    rememberMe = true,
  ): Promise<
    | { requiresTwoFactor: true; challenge: LoginChallengePayload }
    | { requiresTwoFactor: false; user: AuthUser }
  > {
    const res = await api<ApiResponse<LoginResponsePayload>>('/auth/login', {
      method: 'POST',
      body: { email, password, rememberMe },
    });

    if (res.data.requiresTwoFactor) {
      return {
        requiresTwoFactor: true,
        challenge: res.data,
      };
    }

    resetBranchState();
    writeAuthToken(res.data.accessToken, rememberMe);
    user.value = res.data.user;
    return {
      requiresTwoFactor: false,
      user: res.data.user,
    };
  }

  /** Completes 2FA login by verifying the 6-digit OTP code and storing the returned JWT. */
  async function verifyLoginOtp(
    challengeToken: string,
    code: string,
    rememberMe = true,
  ): Promise<AuthUser> {
    const res = await api<ApiResponse<AuthPayload>>('/auth/login/verify-otp', {
      method: 'POST',
      body: { challengeToken, code },
    });
    resetBranchState();
    writeAuthToken(res.data.accessToken, rememberMe);
    user.value = res.data.user;
    return res.data.user;
  }

  /** Requests a fresh 6-digit login OTP for an active 2FA challenge. */
  async function resendLoginOtp(
    challengeToken: string,
  ): Promise<LoginChallengePayload> {
    const res = await api<ApiResponse<LoginChallengePayload>>(
      '/auth/login/resend-otp',
      {
        method: 'POST',
        body: { challengeToken },
      },
    );
    return res.data;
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
    resetBranchState();
    writeAuthToken(res.data.accessToken, true);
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
      writeAuthToken(null);
      user.value = null;
      resetBranchState();
      return null;
    }
  }

  /** Revokes the session server-side and clears auth cookies and cached branch state. */
  async function logout() {
    if (token.value) {
      try {
        await api('/auth/logout', { method: 'POST' });
      } catch {
        // Proceed with local cleanup even if token is already expired.
      }
    }
    writeAuthToken(null);
    user.value = null;
    resetBranchState();
  }

  /** Signs in as a target user using a short-lived server-signed impersonation JWT. */
  async function impersonate(userId: string) {
    const res = await api<ApiResponse<AuthPayload>>(
      `/auth/impersonate/${userId}`,
      { method: 'POST' },
    );
    resetBranchState();
    writeAuthToken(res.data.accessToken, false);
    user.value = res.data.user;
    return res.data.user;
  }

  /** Exits an active impersonation session and restores the original admin JWT. */
  async function exitImpersonation() {
    const res = await api<ApiResponse<AuthPayload>>('/auth/impersonate/exit', {
      method: 'POST',
    });
    resetBranchState();
    writeAuthToken(res.data.accessToken, false);
    user.value = res.data.user;
    return res.data.user;
  }

  const isImpersonating = computed(() => Boolean(user.value?.impersonatedBy));

  /** Checks whether the current user holds the given permission key (super-admin always passes). */
  function hasPermission(key: string) {
    if (user.value?.role?.name === 'super-admin') {
      return true;
    }
    return user.value?.permissions?.includes(key) ?? false;
  }

  const canManageAllBranches = computed(
    () =>
      user.value?.role?.name === 'super-admin' ||
      hasPermission('branch:manage_all'),
  );

  const isAdmin = computed(
    () =>
      user.value?.role?.name === 'super-admin' ||
      hasPermission('branch:read') ||
      hasPermission('user:read') ||
      hasPermission('role:read') ||
      hasPermission('menu:read'),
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
    canManageAllBranches,
    login,
    verifyLoginOtp,
    resendLoginOtp,
    register,
    fetchMe,
    logout,
    impersonate,
    exitImpersonation,
    hasPermission,
    getDefaultRoute,
  };
};
