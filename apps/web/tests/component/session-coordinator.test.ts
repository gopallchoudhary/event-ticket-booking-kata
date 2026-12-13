import type { PublicUser } from "@repo/contracts";
import { expect, it, vi } from "vitest";
import {
  SessionCoordinator,
  type BroadcastChannelLike,
  type LockManagerLike,
  type SessionBroadcast,
} from "../../src/modules/auth/session-coordinator";

function createSharedLock(): LockManagerLike {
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

function createChannelBus() {
  const listeners = new Set<(event: MessageEvent<SessionBroadcast>) => void>();
  const posted: SessionBroadcast[] = [];
  const connect = (): BroadcastChannelLike => ({
    postMessage: (message) => {
      posted.push(message);
      const event = { data: message } as MessageEvent<SessionBroadcast>;
      for (const listener of listeners) {
        listener(event);
      }
    },
    addEventListener: (_type, listener) => {
      listeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener);
    },
  });
  return { posted, connect };
}

const alice: PublicUser = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Alice",
  email: "alice@example.com",
  role: "USER",
};

it("serializes overlapping tab refreshes under Web Lock and rechecks /me before refreshing", async () => {
  const locks = createSharedLock();
  const bus = createChannelBus();
  let accessFresh = false;
  let refreshCount = 0;
  let meCount = 0;
  const setStorageSpy = vi.spyOn(Storage.prototype, "setItem");

  const sharedCalls = {
    fetchMe: async () => {
      meCount++;
      return accessFresh ? alice : null;
    },
    postRefresh: async () => {
      refreshCount++;
      await new Promise((r) => setTimeout(r, 15));
      accessFresh = true;
      return alice;
    },
    postLogout: async () => {},
  };

  const tabAChange = vi.fn();
  const tabBChange = vi.fn();
  const tabA = new SessionCoordinator({
    tabId: "tab-a",
    ...sharedCalls,
    locks,
    channel: bus.connect(),
    onSessionChange: tabAChange,
  });
  const tabB = new SessionCoordinator({
    tabId: "tab-b",
    ...sharedCalls,
    locks,
    channel: bus.connect(),
    onSessionChange: tabBChange,
  });

  const [resA, resB] = await Promise.all([tabA.refresh(), tabB.refresh()]);
  expect(resA).toBe(true);
  expect(resB).toBe(true);
  expect(refreshCount).toBe(1);
  expect(meCount).toBe(2);
  expect(bus.posted).toEqual([{ type: "REFRESH", tabId: "tab-a" }]);
  expect(tabBChange).toHaveBeenCalledWith({ type: "REFRESH" });
  expect(setStorageSpy).not.toHaveBeenCalled();

  tabA.dispose();
  tabB.dispose();
});

it("serializes logout under the lock and broadcasts LOGOUT across tabs", async () => {
  const locks = createSharedLock();
  const bus = createChannelBus();
  const events: string[] = [];
  const tabBChange = vi.fn();

  const tabA = new SessionCoordinator({
    tabId: "tab-a",
    fetchMe: async () => alice,
    postRefresh: async () => {
      events.push("refresh");
      return alice;
    },
    postLogout: async () => {
      await new Promise((r) => setTimeout(r, 15));
      events.push("logout");
    },
    locks,
    channel: bus.connect(),
  });

  const tabB = new SessionCoordinator({
    tabId: "tab-b",
    fetchMe: async () => null,
    postRefresh: async () => null,
    postLogout: async () => {},
    locks,
    channel: bus.connect(),
    onSessionChange: tabBChange,
  });

  await tabA.logout();
  expect(events).toEqual(["logout"]);
  expect(bus.posted).toEqual([{ type: "LOGOUT", tabId: "tab-a" }]);
  expect(tabBChange).toHaveBeenCalledWith({ type: "LOGOUT", user: null });

  tabA.dispose();
  tabB.dispose();
});
