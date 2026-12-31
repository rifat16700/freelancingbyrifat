import { Component, useEffect, useState, type ErrorInfo, type ReactElement, type ReactNode } from "react";
import { AlertTriangle, Lock, RotateCcw } from "lucide-react";
import { StoreProvider, useStore } from "./store";
import { go, useRoute } from "./router";
import { Layout } from "./components/Layout";
import { Login } from "./pages/Login";
import { Dashboard } from "./pages/Dashboard";
import { Insights } from "./pages/Insights";
import { Orders } from "./pages/Orders";
import { Customers } from "./pages/Customers";
import { Products } from "./pages/Products";
import { Categories, Brands } from "./pages/Catalog";
import { Banners, Sections } from "./pages/Storefront";
import { Promos } from "./pages/Promos";
import { Reviews } from "./pages/Reviews";
import { VideoReviews } from "./pages/VideoReviews";
import { Delivery, Addons } from "./pages/Checkout";
import { Settings } from "./pages/Settings";
import { Theme, Tracking } from "./pages/Branding";
import { Staff } from "./pages/Staff";
import { Developer } from "./pages/Developer";
import { AiAgentHub } from "./pages/AiAgentHub";
import { getAdminToken, proxyFetch } from "./lib/api";
import { setEnvFraudKeys } from "./lib/fraudRules";
import { setEnvMasterAiKey } from "./lib/adminAi";
import { hasFeature, syncRuntimeFeatures } from "./lib/features";
import { ALL_NAV } from "./nav";

const ROUTES: Record<string, () => ReactElement> = {
  "/dashboard": () => <Dashboard />,
  "/insights": () => <Insights />,
  "/orders": () => <Orders />,
  "/customers": () => <Customers />,
  "/products": () => <Products />,
  "/categories": () => <Categories />,
  "/brands": () => <Brands />,
  "/banners": () => <Banners />,
  "/sections": () => <Sections />,
  "/promos": () => <Promos />,
  "/reviews": () => <Reviews />,
  "/video-reviews": () => <VideoReviews />,
  "/delivery": () => <Delivery />,
  "/addons": () => <Addons />,
  "/settings": () => <Settings />,
  "/theme": () => <Theme />,
  "/tracking": () => <Tracking />,
  "/staff": () => <Staff />,
  "/developer": () => <Developer />,
  "/ai-agent": () => <AiAgentHub />,
};

// Isolates route-level runtime errors so a single page crash never blanks out the sidebar/layout shell.
class PageErrorBoundary extends Component<
  { children: ReactNode; lang: string; onDashboard: () => void },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || "Unexpected rendering error" };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[Admin PageErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const isBn = this.props.lang === "bn";
    return (
      <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-rose-200/80 bg-white p-8 text-center shadow-sm dark:border-rose-500/30 dark:bg-slate-900">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
          <AlertTriangle size={26} />
        </div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {isBn ? "এই পেজটি লোড করতে সমস্যা হয়েছে" : "Something went wrong on this page"}
        </h2>
        <p className="mt-2 break-words rounded-xl bg-slate-50 px-3 py-2 font-mono text-xs text-rose-600 dark:bg-slate-800 dark:text-rose-300">
          {this.state.message}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            <RotateCcw size={14} />
            {isBn ? "রিলোড করুন" : "Reload"}
          </button>
          <button
            type="button"
            onClick={this.props.onDashboard}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {isBn ? "ড্যাশবোর্ডে ফিরে যান" : "Back to Dashboard"}
          </button>
        </div>
      </div>
    );
  }
}

function Shell() {
  const { path } = useRoute();
  const { authUser, setAuthUser, lang } = useStore();
  const [checking, setChecking] = useState(() => Boolean(getAdminToken()));
  const [, setFeatureTick] = useState(0);

  // Sync live package flags from Cloudflare Functions so locked modules stay accurate
  // even when FEATURE_FLAGS changes in Cloudflare without rebuilding admin/index.html.
  useEffect(() => {
    let mounted = true;
    syncRuntimeFeatures().then((changed) => {
      if (mounted && changed) setFeatureTick((v) => v + 1);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const tok = getAdminToken();
    if (!tok) {
      setChecking(false);
      return;
    }
    let mounted = true;
    proxyFetch("/verify-token", {})
      .then((res) => {
        if (!mounted) return;
        if (res?.valid && res?.user) {
          if (res.fraud_keys) setEnvFraudKeys(res.fraud_keys);
          if (res.master_ai_key) setEnvMasterAiKey(res.master_ai_key);
          setAuthUser({
            email: String(res.user.sub || res.user.email || "admin"),
            role: String(res.user.role || "master_admin"),
            permissions: res.user.permissions || ["*"],
          });
        } else {
          setEnvFraudKeys(null);
          setEnvMasterAiKey(null);
          try {
            localStorage.removeItem("admin_token");
            localStorage.removeItem("admin_token_exp");
          } catch {}
          setAuthUser(null);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setAuthUser(null);
      })
      .finally(() => {
        if (mounted) setChecking(false);
      });
    return () => { mounted = false; };
  }, [setAuthUser]);

  useEffect(() => {
    const onUnauth = () => setAuthUser(null);
    window.addEventListener("adm-unauthorized", onUnauth);
    return () => window.removeEventListener("adm-unauthorized", onUnauth);
  }, [setAuthUser]);

  const handleLogout = async () => {
    try { await proxyFetch("/admin-logout", {}); } catch {}
    setEnvFraudKeys(null);
    setEnvMasterAiKey(null);
    try {
      localStorage.removeItem("admin_token");
      localStorage.removeItem("admin_token_exp");
    } catch {}
    setAuthUser(null);
  };

  if (checking) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-600">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          <span className="text-sm font-medium">Verifying admin session…</span>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <Login onDone={(u) => setAuthUser(u)} />;
  }

  // Check nav route before falling back so locked external tools (e.g. /tool-salary)
  // show the in-app package-locked screen instead of redirecting to /dashboard.
  const directNav = ALL_NAV.find((n) => n.path === path);
  const resolvedPath = ROUTES[path] ? path : (directNav ? path : "/dashboard");
  const matchedNav = directNav || ALL_NAV.find((n) => n.path === resolvedPath);
  const blocked = matchedNav?.feature ? !hasFeature(matchedNav.feature) : false;
  const page = ROUTES[resolvedPath];
  return (
    <Layout path={resolvedPath} onLogout={handleLogout}>
      {blocked ? (
        <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-amber-200/80 bg-white p-8 text-center shadow-sm dark:border-amber-500/30 dark:bg-slate-900">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
            <Lock size={26} />
          </div>
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <span>{matchedNav ? (lang === "bn" ? matchedNav.bn : matchedNav.en) : resolvedPath}</span>
            {matchedNav?.feature && (
              <code className="rounded bg-white px-1.5 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-slate-950 dark:text-amber-300">
                {matchedNav.feature}
              </code>
            )}
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
            This feature is not available on this package
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Please upgrade your package to unlock this feature.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            এই ফিচারটি আপনার বর্তমান প্যাকেজে উপলব্ধ নয়। চালু করতে প্যাকেজ আপগ্রেড করুন।
          </p>
          {resolvedPath !== "/dashboard" && hasFeature("kpi") && (
            <button
              type="button"
              onClick={() => go("/dashboard")}
              className="mt-6 inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
            >
              {lang === "bn" ? "ড্যাশবোর্ডে ফিরে যান" : "Back to Dashboard"}
            </button>
          )}
        </div>
      ) : (
        <PageErrorBoundary key={resolvedPath} lang={lang} onDashboard={() => go("/dashboard")}>
          {page ? page() : null}
        </PageErrorBoundary>
      )}
    </Layout>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
