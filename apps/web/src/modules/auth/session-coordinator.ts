import type { PublicUser } from "@repo/contracts";

export type SessionBroadcast = {
  type: "LOGIN" | "REFRESH" | "LOGOUT";
  tabId: string;
};

export type LockManagerLike = {
  request: <T>(name: string, callback: () => Promise<T>) => Promise<T>;
};

export type BroadcastChannelLike = {
  postMessage: (message: SessionBroadcast) => void;
  addEventListener: (
    type: "message",
    listener: (event: MessageEvent<SessionBroadcast>) => void,
  ) => void;
  removeEventListener: (
    type: "message",
    listener: (event: MessageEvent<SessionBroadcast>) => void,
  ) => void;
  close?: () => void;
};

export type SessionCoordinatorOptions = {
  tabId?: string;
  fetchMe: () => Promise<PublicUser | null>;
  postRefresh: () => Promise<PublicUser | null>;
  postLogout: () => Promise<void>;
  locks?: LockManagerLike;
  channel?: BroadcastChannelLike;
  onSessionChange?: (event: {
    type: "LOGIN" | "REFRESH" | "LOGOUT";
    user?: PublicUser | null;
  }) => void;
};

export class SessionCoordinator {
  constructor(_options: SessionCoordinatorOptions) {}

  refresh(): Promise<boolean> {
    return Promise.resolve(false);
  }

  logout(): Promise<void> {
    return Promise.resolve();
  }

  notifyLogin(_user: PublicUser): void {}

  dispose(): void {}
}
