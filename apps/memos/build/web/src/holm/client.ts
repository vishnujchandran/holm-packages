import { create, fromJson, type JsonValue, type Message, toJson } from "@bufbuild/protobuf";
import type { GenMessage } from "@bufbuild/protobuf/codegenv2";
import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import {
  type Attachment,
  AttachmentSchema,
  type ListAttachmentsRequest,
  type ListAttachmentsResponse,
  ListAttachmentsResponseSchema,
  type UploadAttachmentRequest,
  type UploadAttachmentResponse,
  UploadAttachmentResponseSchema,
} from "@/types/proto/api/attachment_service_pb";
import { State } from "@/types/proto/api/common_pb";
import {
  InstanceAccessMode,
  type InstanceProfile,
  InstanceProfileSchema,
  type InstanceSetting,
  InstanceSetting_Key,
  InstanceSettingSchema,
} from "@/types/proto/api/instance_service_pb";
import {
  type CreateMemoRequest,
  type CreateMemoShareRequest,
  type DeleteMemoRequest,
  type GetMemoRequest,
  type ListMemosRequest,
  type ListMemosResponse,
  ListMemosResponseSchema,
  type Memo,
  MemoSchema,
  type UpdateMemoRequest,
} from "@/types/proto/api/memo_service_pb";
import {
  type BatchGetUsersRequest,
  type BatchGetUsersResponse,
  BatchGetUsersResponseSchema,
  type ListUserSettingsResponse,
  ListUserSettingsResponseSchema,
  type User,
  User_Role,
  UserSchema,
  type UserSetting,
  UserSettingSchema,
} from "@/types/proto/api/user_service_pb";

interface HolmSessionResponse {
  user?: JsonValue;
  loginUrl?: string;
  accountUrl?: string;
  logoutUrl?: string;
}

let lastSession: HolmSessionResponse | undefined;

export const getLastHolmSession = (): HolmSessionResponse | undefined => lastSession;

export async function getHolmSession(
  returnPath = window.location.pathname + window.location.search + window.location.hash,
): Promise<HolmSessionResponse> {
  const session = (await jsonRequest(`/api/holm/session?return=${encodeURIComponent(returnPath)}`)) as HolmSessionResponse;
  lastSession = session;
  return session;
}

async function jsonRequest(path: string, body?: unknown, init?: RequestInit): Promise<unknown> {
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "include",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    ...init,
  });
  if (!response.ok) {
    const message = await response.text().catch(() => "");
    throw new Error(message || `${response.status} ${response.statusText}`);
  }
  if (response.status === 204) return {};
  return response.json();
}

const postJson = (path: string, body: unknown) => jsonRequest(path, body);

const readMessage = <T extends Message>(schema: GenMessage<T>, value: unknown): T =>
  fromJson(schema, value as JsonValue, { ignoreUnknownFields: true }) as T;

const writeMessage = <T extends Message>(schema: GenMessage<T>, value: T): JsonValue => toJson(schema, value);

const currentUserSettings = (userName: string): UserSetting[] => [
  create(UserSettingSchema, {
    name: `${userName}/settings/GENERAL`,
    value: { case: "generalSetting", value: { memoVisibility: "PRIVATE", theme: "system" } },
  }),
  create(UserSettingSchema, { name: `${userName}/settings/TAGS`, value: { case: "tagsSetting", value: { tags: {} } } }),
  create(UserSettingSchema, { name: `${userName}/settings/EDITOR`, value: { case: "editorSetting", value: {} } }),
];

export const holmAuthServiceClient = {
  async refreshToken() {
    const { user } = await getHolmSession();
    if (!user) throw new Error("Unauthenticated");
    return { accessToken: "holm-session", accessTokenExpireTime: timestampFromDate(new Date(Date.now() + 60 * 60 * 1000)) };
  },
  async getCurrentUser() {
    const { user } = await getHolmSession();
    if (!user) throw new Error("Unauthenticated");
    return { user: readMessage(UserSchema, user) };
  },
  async signOut() {
    const session = lastSession ?? (await getHolmSession());
    await fetch(session.logoutUrl || "/api/holm/logout", {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    return {};
  },
};

export const holmInstanceServiceClient = {
  async getInstanceProfile(): Promise<InstanceProfile> {
    return create(InstanceProfileSchema, {
      version: "26.11.3-holm",
      commit: "09a874553a767d0b627c430b896809cf4cf8c3e6",
      instanceUrl: window.location.origin,
      accessMode: InstanceAccessMode.PUBLIC,
      needsSetup: false,
      demo: false,
    });
  },
  async batchGetInstanceSettings(): Promise<{ instanceSettings: InstanceSetting[] }> {
    return {
      instanceSettings: [
        create(InstanceSettingSchema, { name: "instance/settings/GENERAL", value: { case: "generalSetting", value: {} } }),
      ],
    };
  },
  async getInstanceSetting({ name }: { name: string }): Promise<InstanceSetting> {
    if (name.endsWith(`/${InstanceSetting_Key[InstanceSetting_Key.ACCESS]}`)) {
      return create(InstanceSettingSchema, { name, value: { case: "accessSetting", value: { accessMode: InstanceAccessMode.PUBLIC } } });
    }
    return create(InstanceSettingSchema, { name, value: { case: "generalSetting", value: {} } });
  },
  async updateInstanceSetting({ instanceSetting }: { instanceSetting: InstanceSetting }): Promise<InstanceSetting> {
    return instanceSetting;
  },
};

export const holmUserServiceClient = {
  async listUserSettings({ parent }: { parent: string }): Promise<ListUserSettingsResponse> {
    return create(ListUserSettingsResponseSchema, { userSettings: currentUserSettings(parent) });
  },
  async batchGetUsers({ names }: BatchGetUsersRequest): Promise<BatchGetUsersResponse> {
    const response = await postJson("/api/holm/users:batchGet", { names });
    return readMessage(BatchGetUsersResponseSchema, response);
  },
  async getUser({ name }: { name: string }): Promise<User> {
    const response = await postJson("/api/holm/users:get", { name });
    return readMessage(UserSchema, response);
  },
  async listUserStats() {
    return { userStats: [] };
  },
  async getUserStats() {
    return { name: "users/-/stats" };
  },
  async getUserUsage() {
    return { name: "users/-/usage", memoCount: 0n, storageBytes: 0n };
  },
  async listMemoViews() {
    return { memoViews: [], nextPageToken: "" };
  },
  async listUserNotifications() {
    return { notifications: [], nextPageToken: "" };
  },
  async updateUserSetting({ userSetting }: { userSetting: UserSetting }): Promise<UserSetting> {
    return userSetting;
  },
  async updateUser({ user }: { user: User }): Promise<User> {
    return user;
  },
  async listUsers(): Promise<{ users: User[]; nextPageToken: string }> {
    return { users: [], nextPageToken: "" };
  },
};

export const holmMemoServiceClient = {
  async listMemos(request: ListMemosRequest): Promise<ListMemosResponse> {
    const response = await postJson("/api/holm/memos:list", request);
    return readMessage(ListMemosResponseSchema, response);
  },
  async getMemo(request: GetMemoRequest): Promise<Memo> {
    const response = await postJson("/api/holm/memos:get", request);
    return readMessage(MemoSchema, response);
  },
  async createMemo(request: CreateMemoRequest): Promise<Memo> {
    if (!request.memo) throw new Error("Memo is required");
    const response = await postJson("/api/holm/memos:create", { memo: writeMessage(MemoSchema, request.memo), memoId: request.memoId });
    return readMessage(MemoSchema, response);
  },
  async updateMemo(request: UpdateMemoRequest): Promise<Memo> {
    if (!request.memo) throw new Error("Memo is required");
    const response = await postJson("/api/holm/memos:update", {
      memo: writeMessage(MemoSchema, request.memo),
      updateMask: request.updateMask?.paths ?? [],
    });
    return readMessage(MemoSchema, response);
  },
  async deleteMemo(request: DeleteMemoRequest) {
    await postJson("/api/holm/memos:delete", request);
    return {};
  },
  async listMemoAttachments({ parent }: { parent: string }) {
    const response = await postJson("/api/holm/memos/attachments:list", { parent });
    return response as { attachments: Attachment[]; nextPageToken: string };
  },
  async setMemoAttachments({ name, attachments }: { name: string; attachments: Attachment[] }) {
    await postJson("/api/holm/memos/attachments:set", { name, attachments: attachments.map((a) => writeMessage(AttachmentSchema, a)) });
    return {};
  },
  async listMemoRelations(request: { parent: string; pageSize?: number; pageToken?: string }) {
    return (await postJson("/api/holm/memos/relations:list", request)) as { relations: unknown[]; nextPageToken: string };
  },
  async setMemoRelations(request: { name: string; relations: unknown[] }) {
    await postJson("/api/holm/memos/relations:set", request);
    return {};
  },
  async listMemoReactions(request: { parent: string; pageSize?: number; pageToken?: string }) {
    return (await postJson("/api/holm/memos/reactions:list", request)) as { reactions: unknown[]; nextPageToken: string };
  },
  async upsertMemoReaction(request: { parent: string; reaction?: { reactionType?: string } }) {
    return (await postJson("/api/holm/memos/reactions:upsert", request)) as unknown;
  },
  async deleteMemoReaction(request: { name: string }) {
    await postJson("/api/holm/memos/reactions:delete", request);
    return {};
  },
  async listMemoShares(request: { parent: string }) {
    return (await postJson("/api/holm/memos/shares:list", request)) as { memoShares: unknown[] };
  },
  async createMemoShare(request: CreateMemoShareRequest) {
    return (await postJson("/api/holm/memos/shares:create", request)) as unknown;
  },
  async deleteMemoShare(request: { name: string }) {
    await postJson("/api/holm/memos/shares:delete", request);
    return {};
  },
  async getSharedMemo(request: { shareToken: string }) {
    const response = await postJson("/api/holm/memos/shares:get", request);
    return readMessage(MemoSchema, response);
  }, 
  async getLinkMetadata({ url }: { url: string }) {
    return { url, title: url, description: "", image: "" };
  },
  async batchGetLinkMetadata({ urls }: { urls: string[] }) {
    return { linkMetadata: urls.map((url) => ({ url, title: url, description: "", image: "" })) };
  },
};

export const holmAttachmentServiceClient = {
  async listAttachments(request: ListAttachmentsRequest): Promise<ListAttachmentsResponse> {
    const response = await postJson("/api/holm/attachments:list", request);
    return readMessage(ListAttachmentsResponseSchema, response);
  },
  async uploadAttachment(request: UploadAttachmentRequest): Promise<UploadAttachmentResponse> {
    const upload = request.upload;
    const data = request.data ? Array.from(request.data) : [];
    const response = await postJson("/api/holm/attachments:upload", {
      upload:
        upload.case === "spec"
          ? { case: "spec", value: writeMessage(AttachmentSchema, upload.value.attachment ?? create(AttachmentSchema)) }
          : upload,
      totalSize: upload.case === "spec" ? upload.value.totalSize?.toString() : undefined,
      writeOffset: request.writeOffset.toString(),
      data,
      finishWrite: request.finishWrite,
    });
    return readMessage(UploadAttachmentResponseSchema, response);
  },
  async getAttachment({ name }: { name: string }): Promise<Attachment> {
    const response = await postJson("/api/holm/attachments:get", { name });
    return readMessage(AttachmentSchema, response);
  },
  async batchDeleteAttachments() {
    return {};
  },
  async deleteAttachment() {
    return {};
  },
  async updateAttachment({ attachment }: { attachment: Attachment }): Promise<Attachment> {
    return attachment;
  },
};

export const holmIdentityProviderServiceClient = {
  async listIdentityProviders() {
    return { identityProviders: [], nextPageToken: "" };
  },
};

export const holmAIServiceClient = {
  async listAIProviderTypes() {
    return { providerTypes: [] };
  },
};

export const holmSpaceServiceClient = {
  async listSpaces() {
    return (await postJson("/api/holm/spaces:list", {})) as { spaces: unknown[]; nextPageToken: string };
  },
  async getSpace(request: { name: string }) {
    return (await postJson("/api/holm/spaces:get", request)) as unknown;
  },
};

export function holmFallbackUser(): User {
  return create(UserSchema, { name: "users/holm", username: "holm", displayName: "Holm", role: User_Role.USER, state: State.NORMAL });
}
