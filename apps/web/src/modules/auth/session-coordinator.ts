import type { Profile } from "@repo/contracts";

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
  fetchMe: () => Promise<Profile | null>;
  postRefresh: () => Promise<Profile | null>;
  postLogout: () => Promise<void>;
  locks?: LockManagerLike;
  channel?: BroadcastChannelLike;
  onSessionChange?: (event: {
    type: "LOGIN" | "REFRESH" | "LOGOUT";
    user?: Profile | null;
  }) => void;
};

const LOCK_NAME = "ticket-session-refresh";
const CHANNEL_NAME = "ticket-auth-channel";

function createFallbackLock(): LockManagerLike {
  let tail = Promise.resolve();
  return {
    request: async <T>(_name: string, callback: () => Promise<T>) => {
      const prev = tail;
      let release!: () => void;
      tail = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;
      try {
        return await callback();
      } finally {
        release();
      }
    },
  };
}

export class SessionCoordinator {
  private readonly options: SessionCoordinatorOptions;
  private readonly tabId: string;
  private readonly locks: LockManagerLike;
  private readonly channel?: BroadcastChannelLike;
  private inFlightRefresh: Promise<boolean> | null = null;
  private readonly onMessage = (event: MessageEvent<SessionBroadcast>) => {
    const data = event.data;
    if (!data || data.tabId === this.tabId) return;
    if (data.type === "LOGOUT") {
      this.options.onSessionChange?.({ type: "LOGOUT", user: null });
      return;
    }
    this.options.onSessionChange?.({ type: data.type });
  };

  constructor(options: SessionCoordinatorOptions) {
    this.options = options;
    this.tabId = options.tabId ?? crypto.randomUUID();
    this.locks =
      options.locks ??
      (typeof navigator !== "undefined" && navigator.locks
        ? navigator.locks
        : createFallbackLock());
    this.channel =
      options.channel ??
      (typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel(CHANNEL_NAME)
        : undefined);
    this.channel?.addEventListener("message", this.onMessage);
  }

  private broadcast(type: SessionBroadcast["type"]) {
    this.channel?.postMessage({ type, tabId: this.tabId });
  }

  refresh(): Promise<boolean> {
    if (!this.inFlightRefresh) {
      this.inFlightRefresh = this.locks
        .request(LOCK_NAME, async () => {
          const current = await this.options.fetchMe();
          if (current) {
            this.options.onSessionChange?.({ type: "REFRESH", user: current });
            return true;
          }
          const renewed = await this.options.postRefresh();
          if (!renewed) {
            this.options.onSessionChange?.({ type: "LOGOUT", user: null });
            return false;
          }
          this.broadcast("REFRESH");
          this.options.onSessionChange?.({ type: "REFRESH", user: renewed });
          return true;
        })
        .finally(() => {
          this.inFlightRefresh = null;
        });
    }
    return this.inFlightRefresh;
  }

  async logout(): Promise<void> {
    await this.locks.request(LOCK_NAME, async () => {
      try {
        await this.options.postLogout();
      } finally {
        this.broadcast("LOGOUT");
        this.options.onSessionChange?.({ type: "LOGOUT", user: null });
      }
    });
  }

  notifyLogin(user: Profile): void {
    this.broadcast("LOGIN");
    this.options.onSessionChange?.({ type: "LOGIN", user });
  }

  dispose(): void {
    this.channel?.removeEventListener("message", this.onMessage);
    this.channel?.close?.();
  }
}
