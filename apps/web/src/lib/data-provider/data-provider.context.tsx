'use client';

import {
  AuthSessionResponse,
  ChangePasswordRequestDto,
  CollectionCounts,
  DEMO_ACCOUNTS,
  PublicUser,
  ROLE_LABELS,
  RuntimeMode,
  SystemStateDto,
  UpdateProfileRequestDto,
  UserRole,
} from '@lms/shared';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useToast } from '@/components/shell/ToastProvider';
import { sharedHttpClient } from './http-client';
import { HybridLocalStorageDataProvider } from './hybrid-localstorage.provider';
import {
  StoredAuthSession,
  clearAuthSession,
  getLocalCounts,
  getMeta,
  loadAuthSession,
  saveAuthSession,
} from './local-storage-store';
import { RestApiDataProvider } from './rest-api.provider';
import { ClientApiError, IDataProvider } from './types';

interface DataProviderContextValue {
  provider: IDataProvider;
  systemState: SystemStateDto | null;
  localCounts: CollectionCounts;
  isLoading: boolean;
  isMutating: boolean;
  apiOnline: boolean;
  lastError: string | null;
  previewRole: UserRole;
  setPreviewRole: (role: UserRole) => void;
  currentUser: PublicUser | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  syncLocalCounts: () => void;
  refreshState: () => Promise<SystemStateDto | null>;
  toggleDbMode: (enabled: boolean) => Promise<void>;
  seedDemo: () => Promise<void>;
  resetDemo: () => Promise<void>;
  login: (username: string, password: string) => Promise<PublicUser>;
  quickLogin: (role: UserRole) => Promise<PublicUser | null>;
  logout: () => Promise<void>;
  updateProfile: (dto: UpdateProfileRequestDto) => Promise<PublicUser>;
  changePassword: (dto: ChangePasswordRequestDto) => Promise<void>;
}

const EMPTY_COUNTS: CollectionCounts = {
  users: 0,
  courses: 0,
  classes: 0,
  enrollments: 0,
  video_progress: 0,
  quizzes: 0,
  quiz_attempts: 0,
  assignments: 0,
  submissions: 0,
  audit_logs: 0,
};

const DataProviderContext = createContext<DataProviderContextValue | null>(null);

function buildOfflineFallbackState(localCounts: CollectionCounts): SystemStateDto {
  const meta = getMeta();
  const hasLocal = Object.values(localCounts).some((count) => count > 0);
  return {
    dbEnabled: false,
    dbConnected: false,
    runtimeMode: RuntimeMode.LOCALSTORAGE_HYBRID,
    stateVersion: meta?.stateVersion ?? 0,
    seeded: hasLocal,
    demoControlEnabled: true,
    counts: localCounts,
    lastUpdatedAt: meta?.updatedAt ?? new Date().toISOString(),
  };
}

export function DataProviderProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const restProvider = useMemo(() => new RestApiDataProvider(sharedHttpClient), []);
  const hybridProvider = useMemo(
    () => new HybridLocalStorageDataProvider(sharedHttpClient),
    [],
  );

  const [systemState, setSystemState] = useState<SystemStateDto | null>(null);
  const [localCounts, setLocalCounts] = useState<CollectionCounts>(EMPTY_COUNTS);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [apiOnline, setApiOnline] = useState<boolean>(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [previewRole, setPreviewRoleState] = useState<UserRole>(UserRole.STUDENT);

  const [authSession, setAuthSession] = useState<StoredAuthSession | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const sessionRef = useRef<StoredAuthSession | null>(null);

  const activeProvider: IDataProvider = useMemo(() => {
    if (systemState?.runtimeMode === RuntimeMode.DB_FULL && systemState.dbEnabled) {
      return restProvider;
    }
    return hybridProvider;
  }, [hybridProvider, restProvider, systemState?.dbEnabled, systemState?.runtimeMode]);

  const syncLocalCounts = useCallback(() => {
    setLocalCounts(getLocalCounts());
  }, []);

  const persistSession = useCallback((session: AuthSessionResponse | StoredAuthSession) => {
    const normalized: StoredAuthSession = {
      user: session.user,
      tokens: session.tokens,
    };
    sessionRef.current = normalized;
    setAuthSession(normalized);
    setPreviewRoleState(normalized.user.role);
    saveAuthSession(normalized);
  }, []);

  const clearSession = useCallback(() => {
    sessionRef.current = null;
    setAuthSession(null);
    clearAuthSession();
  }, []);

  const setPreviewRole = useCallback((role: UserRole) => {
    if (sessionRef.current?.user) {
      setPreviewRoleState(sessionRef.current.user.role);
      return;
    }
    setPreviewRoleState(role);
  }, []);

  const refreshState = useCallback(async (): Promise<SystemStateDto | null> => {
    setIsLoading(true);
    setLastError(null);
    try {
      const initialState = await sharedHttpClient.request<SystemStateDto>('/system/state');
      const targetProvider =
        initialState.runtimeMode === RuntimeMode.DB_FULL && initialState.dbEnabled
          ? restProvider
          : hybridProvider;

      const finalState =
        targetProvider.mode === RuntimeMode.LOCALSTORAGE_HYBRID
          ? await hybridProvider.system.getState()
          : initialState;

      setSystemState(finalState);
      setApiOnline(true);
      syncLocalCounts();
      return finalState;
    } catch (error) {
      const counts = getLocalCounts();
      setLocalCounts(counts);
      if (error instanceof ClientApiError && error.isNetworkError) {
        setApiOnline(false);
        setSystemState(buildOfflineFallbackState(counts));
        setLastError(error.message);
      } else {
        setApiOnline(true);
        const msg =
          error instanceof Error ? error.message : 'Không thể tải trạng thái hệ thống.';
        setLastError(msg);
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [hybridProvider, restProvider, syncLocalCounts]);

  useEffect(() => {
    sharedHttpClient.setStateVersionListener((version) => {
      setSystemState((prev) => (prev ? { ...prev, stateVersion: version } : prev));
    });

    sharedHttpClient.setAuthTokenProvider(
      () => sessionRef.current?.tokens.accessToken ?? null,
    );

    sharedHttpClient.setUnauthorizedHandler(async () => {
      const current = sessionRef.current;
      if (!current?.tokens?.refreshToken) {
        clearSession();
        return null;
      }
      try {
        const refreshed = await restProvider.auth.refresh({
          refreshToken: current.tokens.refreshToken,
        });
        persistSession(refreshed);
        return refreshed.tokens.accessToken;
      } catch {
        clearSession();
        return null;
      }
    });

    const stored = loadAuthSession();
    if (stored) {
      sessionRef.current = stored;
      setAuthSession(stored);
      setPreviewRoleState(stored.user.role);
    }

    let cancelled = false;
    const bootstrap = async () => {
      const state = await refreshState();
      if (cancelled) {
        return;
      }
      const targetProvider =
        state?.runtimeMode === RuntimeMode.DB_FULL && state.dbEnabled
          ? restProvider
          : hybridProvider;

      if (sessionRef.current) {
        try {
          const verifiedUser = await targetProvider.auth.me();
          if (!cancelled && sessionRef.current) {
            persistSession({
              user: verifiedUser,
              tokens: sessionRef.current.tokens,
            });
          }
        } catch (error) {
          if (!cancelled) {
            if (!(error instanceof ClientApiError && error.isNetworkError)) {
              clearSession();
            }
          }
        }
      }

      if (!cancelled) {
        setAuthLoading(false);
      }
    };

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [clearSession, hybridProvider, persistSession, refreshState, restProvider]);

  const toggleDbMode = useCallback(
    async (enabled: boolean) => {
      setIsMutating(true);
      setLastError(null);
      try {
        const nextMode = enabled
          ? RuntimeMode.DB_FULL
          : RuntimeMode.LOCALSTORAGE_HYBRID;
        const nextState = await activeProvider.system.updateConfig({
          dbEnabled: enabled,
          runtimeMode: nextMode,
        });
        setSystemState(nextState);
        setApiOnline(true);
        syncLocalCounts();
        toast.success(
          enabled
            ? 'Đã bật chế độ DB+FE+BE (PostgreSQL/MongoDB).'
            : 'Đã chuyển sang chế độ LocalStorage+BE (Hybrid).',
        );
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Không thể chuyển đổi chế độ lưu trữ.';
        setLastError(msg);
        if (error instanceof ClientApiError && error.isNetworkError) {
          setApiOnline(false);
        }
        toast.error(msg);
      } finally {
        setIsMutating(false);
      }
    },
    [activeProvider, syncLocalCounts, toast],
  );

  const seedDemoInternal = useCallback(async (): Promise<SystemStateDto> => {
    const nextState = await activeProvider.system.seedDemo();
    setSystemState(nextState);
    setApiOnline(true);
    syncLocalCounts();
    return nextState;
  }, [activeProvider, syncLocalCounts]);

  const seedDemo = useCallback(async () => {
    setIsMutating(true);
    setLastError(null);
    try {
      await seedDemoInternal();
      toast.success('Đã nạp dữ liệu mẫu Demo thành công.');
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Không thể nạp dữ liệu mẫu.';
      setLastError(msg);
      if (error instanceof ClientApiError && error.isNetworkError) {
        setApiOnline(false);
      }
      toast.error(msg);
    } finally {
      setIsMutating(false);
    }
  }, [seedDemoInternal, toast]);

  const resetDemo = useCallback(async () => {
    setIsMutating(true);
    setLastError(null);
    try {
      clearSession();
      const nextState = await activeProvider.system.resetDemo();
      setSystemState(nextState);
      setApiOnline(true);
      syncLocalCounts();
      toast.info('Đã đặt lại dữ liệu hệ thống về trạng thái ban đầu.');
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Không thể đặt lại dữ liệu.';
      setLastError(msg);
      if (error instanceof ClientApiError && error.isNetworkError) {
        setApiOnline(false);
      }
      toast.error(msg);
    } finally {
      setIsMutating(false);
    }
  }, [activeProvider, clearSession, syncLocalCounts, toast]);

  const login = useCallback(
    async (username: string, password: string): Promise<PublicUser> => {
      setIsMutating(true);
      setLastError(null);
      try {
        const session = await activeProvider.auth.login({ username, password });
        persistSession(session);
        setApiOnline(true);
        syncLocalCounts();
        return session.user;
      } catch (error) {
        if (error instanceof ClientApiError && error.isNetworkError) {
          setApiOnline(false);
        }
        throw error;
      } finally {
        setIsMutating(false);
      }
    },
    [activeProvider, persistSession, syncLocalCounts],
  );

  const quickLogin = useCallback(
    async (role: UserRole): Promise<PublicUser | null> => {
      const account = DEMO_ACCOUNTS.find((item) => item.role === role);
      if (!account) {
        toast.error('Không tìm thấy tài khoản demo cho vai trò này.');
        return null;
      }

      setIsMutating(true);
      setLastError(null);
      try {
        if (!systemState?.seeded || systemState.counts.users === 0) {
          await seedDemoInternal();
        }
        const session = await activeProvider.auth.login({
          username: account.username,
          password: account.password,
        });
        persistSession(session);
        setApiOnline(true);
        syncLocalCounts();
        toast.success(
          `Đăng nhập nhanh: ${session.user.fullName} (${ROLE_LABELS[session.user.role]})`,
        );
        return session.user;
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'Đăng nhập nhanh thất bại.';
        setLastError(msg);
        if (error instanceof ClientApiError && error.isNetworkError) {
          setApiOnline(false);
        }
        toast.error(msg);
        return null;
      } finally {
        setIsMutating(false);
      }
    },
    [
      activeProvider,
      persistSession,
      seedDemoInternal,
      syncLocalCounts,
      systemState?.counts.users,
      systemState?.seeded,
      toast,
    ],
  );

  const logout = useCallback(async () => {
    setIsMutating(true);
    try {
      const refreshToken = sessionRef.current?.tokens.refreshToken;
      await activeProvider.auth.logout(refreshToken).catch(() => undefined);
      clearSession();
      toast.info('Đã đăng xuất khỏi hệ thống.');
    } finally {
      setIsMutating(false);
    }
  }, [activeProvider, clearSession, toast]);

  const updateProfile = useCallback(
    async (dto: UpdateProfileRequestDto): Promise<PublicUser> => {
      setIsMutating(true);
      try {
        const updatedUser = await activeProvider.auth.updateProfile(dto);
        if (sessionRef.current) {
          persistSession({
            user: updatedUser,
            tokens: sessionRef.current.tokens,
          });
        }
        syncLocalCounts();
        return updatedUser;
      } finally {
        setIsMutating(false);
      }
    },
    [activeProvider, persistSession, syncLocalCounts],
  );

  const changePassword = useCallback(
    async (dto: ChangePasswordRequestDto): Promise<void> => {
      setIsMutating(true);
      try {
        await activeProvider.auth.changePassword(dto);
        syncLocalCounts();
      } finally {
        setIsMutating(false);
      }
    },
    [activeProvider, syncLocalCounts],
  );

  const currentUser = authSession?.user ?? null;
  const isAuthenticated = Boolean(
    authSession?.user && authSession?.tokens?.accessToken,
  );
  const effectivePreviewRole = currentUser?.role ?? previewRole;

  const value = useMemo<DataProviderContextValue>(
    () => ({
      provider: activeProvider,
      systemState,
      localCounts,
      isLoading,
      isMutating,
      apiOnline,
      lastError,
      previewRole: effectivePreviewRole,
      setPreviewRole,
      currentUser,
      isAuthenticated,
      authLoading,
      syncLocalCounts,
      refreshState,
      toggleDbMode,
      seedDemo,
      resetDemo,
      login,
      quickLogin,
      logout,
      updateProfile,
      changePassword,
    }),
    [
      activeProvider,
      apiOnline,
      authLoading,
      changePassword,
      currentUser,
      effectivePreviewRole,
      isAuthenticated,
      isLoading,
      isMutating,
      lastError,
      localCounts,
      login,
      logout,
      quickLogin,
      refreshState,
      resetDemo,
      seedDemo,
      setPreviewRole,
      syncLocalCounts,
      systemState,
      toggleDbMode,
      updateProfile,
    ],
  );

  return (
    <DataProviderContext.Provider value={value}>
      {children}
    </DataProviderContext.Provider>
  );
}

export function useDataProvider(): DataProviderContextValue {
  const ctx = useContext(DataProviderContext);
  if (!ctx) {
    throw new Error('useDataProvider must be used inside DataProviderProvider');
  }
  return ctx;
}
