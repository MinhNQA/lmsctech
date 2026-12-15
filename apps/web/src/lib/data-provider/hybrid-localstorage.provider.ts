import {
  DemoSnapshotPayload,
  RuntimeMode,
  SystemStateDto,
  UpdateSystemConfigDto,
} from '@lms/shared';
import { HttpClient, sharedHttpClient } from './http-client';
import * as localStore from './local-storage-store';
import {
  createAnalyticsNamespace,
  createAssignmentsNamespace,
  createAuditLogsNamespace,
  createAuthNamespace,
  createClassesNamespace,
  createClassPostsNamespace,
  createCoursesNamespace,
  createProgressNamespace,
  createQuizzesNamespace,
  createUsersNamespace,
} from './rest-api.provider';
import {
  AnalyticsProviderNamespace,
  AssignmentsProviderNamespace,
  AuditLogsProviderNamespace,
  AuthProviderNamespace,
  ClassesProviderNamespace,
  ClassPostsProviderNamespace,
  CoursesProviderNamespace,
  IDataProvider,
  ProgressProviderNamespace,
  QuizzesProviderNamespace,
  SystemProviderNamespace,
  UsersProviderNamespace,
} from './types';

function hasSnapshotData(
  snapshot: DemoSnapshotPayload | null,
): snapshot is DemoSnapshotPayload {
  if (!snapshot) {
    return false;
  }
  const hasCollections = Object.values(snapshot.collections).some(
    (items) => Array.isArray(items) && items.length > 0,
  );
  return snapshot.stateVersion > 0 || hasCollections;
}

export class HybridLocalStorageDataProvider implements IDataProvider {
  public readonly mode = RuntimeMode.LOCALSTORAGE_HYBRID;
  public readonly system: SystemProviderNamespace;
  public readonly auth: AuthProviderNamespace;
  public readonly users: UsersProviderNamespace;
  public readonly courses: CoursesProviderNamespace;
  public readonly classes: ClassesProviderNamespace;
  public readonly progress: ProgressProviderNamespace;
  public readonly quizzes: QuizzesProviderNamespace;
  public readonly assignments: AssignmentsProviderNamespace;
  public readonly classPosts: ClassPostsProviderNamespace;
  public readonly analytics: AnalyticsProviderNamespace;
  public readonly auditLogs: AuditLogsProviderNamespace;

  constructor(private readonly http: HttpClient = sharedHttpClient) {
    const mirrorAfterMutation = () => this.mirrorSnapshotSafe();

    this.system = {
      getState: async () => {
        const remoteState = await this.http.request<SystemStateDto>('/system/state');

        if (!remoteState.seeded && remoteState.counts.users === 0) {
          const localSnapshot = localStore.loadSnapshot();
          if (hasSnapshotData(localSnapshot)) {
            const syncedState = await this.http.request<SystemStateDto>('/demo/sync', {
              method: 'POST',
              body: localSnapshot,
            });
            await this.mirrorSnapshotSafe();
            return syncedState;
          }
        } else if (remoteState.stateVersion > 0 || remoteState.seeded) {
          const localMeta = localStore.getMeta();
          if (!localMeta || localMeta.stateVersion !== remoteState.stateVersion) {
            await this.mirrorSnapshotSafe();
          }
        }

        return remoteState;
      },

      updateConfig: async (dto: UpdateSystemConfigDto) => {
        const updated = await this.http.request<SystemStateDto>('/system/config', {
          method: 'PATCH',
          body: dto,
        });
        if (!updated.dbEnabled) {
          await this.mirrorSnapshotSafe();
        }
        return updated;
      },

      seedDemo: async () => {
        const state = await this.http.request<SystemStateDto>('/demo/seed', {
          method: 'POST',
        });
        await this.mirrorSnapshotSafe();
        return state;
      },

      resetDemo: async () => {
        localStore.clearAll();
        const state = await this.http.request<SystemStateDto>('/demo/reset', {
          method: 'POST',
        });
        if (state.stateVersion > 0 || state.seeded) {
          await this.mirrorSnapshotSafe();
        }
        return state;
      },

      getSnapshot: async () => {
        const snapshot = await this.http.request<DemoSnapshotPayload>('/demo/snapshot');
        localStore.saveSnapshot(snapshot);
        return snapshot;
      },

      syncSnapshot: async (payload: DemoSnapshotPayload) => {
        localStore.saveSnapshot(payload);
        return this.http.request<SystemStateDto>('/demo/sync', {
          method: 'POST',
          body: payload,
        });
      },
    };

    this.auth = createAuthNamespace(this.http, mirrorAfterMutation);
    this.users = createUsersNamespace(this.http, mirrorAfterMutation);
    this.courses = createCoursesNamespace(this.http, mirrorAfterMutation);
    this.classes = createClassesNamespace(this.http, mirrorAfterMutation);
    this.progress = createProgressNamespace(this.http, mirrorAfterMutation);
    this.quizzes = createQuizzesNamespace(this.http, mirrorAfterMutation);
    this.assignments = createAssignmentsNamespace(
      this.http,
      mirrorAfterMutation,
    );
    this.classPosts = createClassPostsNamespace(
      this.http,
      mirrorAfterMutation,
    );
    this.analytics = createAnalyticsNamespace(this.http, mirrorAfterMutation);
    this.auditLogs = createAuditLogsNamespace(this.http);
  }

  private async mirrorSnapshotSafe(): Promise<void> {
    try {
      const snapshot = await this.http.request<DemoSnapshotPayload>('/demo/snapshot');
      localStore.saveSnapshot(snapshot);
    } catch {
      // Do not fail primary operation if snapshot mirror fails
    }
  }
}
