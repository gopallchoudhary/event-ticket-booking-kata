import { ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import type { AuthApi } from "../auth.api";
import { useSessionQuery } from "../auth.queries";

export type AdminPageProps = {
  api: AuthApi;
};

export function AdminPage({ api }: AdminPageProps) {
  const { data: user } = useSessionQuery(api);

  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center gap-2 text-indigo-700">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-slate-900">Admin workspace</h1>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        Signed in as administrator {user?.email}.
      </p>
      <div className="mt-5">
        <Link
          to="/dashboard"
          className="text-sm font-medium text-indigo-600 hover:underline"
        >
          Back to dashboard
        </Link>
      </div>
    </section>
  );
}
