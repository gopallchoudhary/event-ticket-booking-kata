import type { Profile } from "@repo/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError } from "axios";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import type { AuthApi } from "../../src/modules/auth/auth.api";
import { authKeys } from "../../src/modules/auth/auth.queries";
import { LoginForm } from "../../src/modules/auth/components/LoginForm";
import { RegisterForm } from "../../src/modules/auth/components/RegisterForm";

function createTestWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

function apiError(status: number, code: string, message: string) {
  return new AxiosError(message, String(status), undefined, undefined, {
    status,
    statusText: String(status),
    headers: {},
    config: {} as never,
    data: { error: { code, message } },
  });
}

const alice: Profile = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Alice",
  email: "alice@example.com",
  role: "USER",
};

function mockApi(overrides: Partial<AuthApi> = {}): AuthApi {
  return {
    me: vi.fn(async () => null),
    login: vi.fn(async () => alice),
    register: vi.fn(async () => alice),
    refresh: vi.fn(async () => null),
    logout: vi.fn(async () => {}),
    ...overrides,
  };
}

it("validates login input, disables submit while pending, and clears error on edit", async () => {
  const user = userEvent.setup();
  let resolveLogin!: (value: Profile) => void;
  const login = vi
    .fn<AuthApi["login"]>()
    .mockRejectedValueOnce(
      apiError(401, "INVALID_CREDENTIALS", "Invalid credentials."),
    )
    .mockImplementationOnce(
      () =>
        new Promise<Profile>((resolve) => {
          resolveLogin = resolve;
        }),
    );
  const api = mockApi({ login });
  const onSuccess = vi.fn();
  const { queryClient, wrapper } = createTestWrapper();

  render(<LoginForm api={api} onSuccess={onSuccess} />, { wrapper });

  await user.click(screen.getByRole("button", { name: /sign in/i }));
  expect(login).not.toHaveBeenCalled();
  expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);

  await user.type(screen.getByLabelText(/email/i), "alice@example.com");
  await user.type(screen.getByLabelText(/password/i), "wrong-password");
  await user.click(screen.getByRole("button", { name: /sign in/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /invalid credentials/i,
  );

  await user.clear(screen.getByLabelText(/password/i));
  await user.type(screen.getByLabelText(/password/i), "correct-pass");
  await waitFor(() => {
    expect(screen.queryByText(/invalid credentials/i)).not.toBeInTheDocument();
  });

  await user.click(screen.getByRole("button", { name: /sign in/i }));
  const submitBtn = screen.getByRole("button", { name: /signing in|sign in/i });
  expect(submitBtn).toBeDisabled();

  resolveLogin(alice);
  await waitFor(() => {
    expect(onSuccess).toHaveBeenCalledWith(alice);
  });
  expect(queryClient.getQueryData(authKeys.me)).toEqual(alice);
});

it("validates registration rules, prevents auto-login, and surfaces EMAIL_TAKEN", async () => {
  const user = userEvent.setup();
  let resolveRegister!: (value: Profile) => void;
  const register = vi
    .fn<AuthApi["register"]>()
    .mockRejectedValueOnce(
      apiError(409, "EMAIL_TAKEN", "Email already registered."),
    )
    .mockImplementationOnce(
      () =>
        new Promise<Profile>((resolve) => {
          resolveRegister = resolve;
        }),
    );
  const login = vi.fn<AuthApi["login"]>();
  const api = mockApi({ register, login });
  const onSuccess = vi.fn();
  const { queryClient, wrapper } = createTestWrapper();
  queryClient.setQueryData(authKeys.me, null);

  render(<RegisterForm api={api} onSuccess={onSuccess} />, { wrapper });

  await user.type(screen.getByLabelText(/name/i), "Alice");
  await user.type(screen.getByLabelText(/email/i), "alice@example.com");
  await user.type(screen.getByLabelText(/password/i), "short");
  await user.click(screen.getByRole("button", { name: /create account/i }));

  expect(register).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toBeInTheDocument();

  await user.clear(screen.getByLabelText(/password/i));
  await user.type(screen.getByLabelText(/password/i), "validpass123");
  await user.click(screen.getByRole("button", { name: /create account/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /already registered/i,
  );

  await user.clear(screen.getByLabelText(/email/i));
  await user.type(screen.getByLabelText(/email/i), "new@example.com");
  await user.click(screen.getByRole("button", { name: /create account/i }));
  expect(
    screen.getByRole("button", { name: /creating account|create account/i }),
  ).toBeDisabled();

  resolveRegister({ ...alice, email: "new@example.com" });
  await waitFor(() => {
    expect(onSuccess).toHaveBeenCalledWith({
      ...alice,
      email: "new@example.com",
    });
  });
  expect(login).not.toHaveBeenCalled();
  expect(queryClient.getQueryData(authKeys.me)).toBeNull();
});
