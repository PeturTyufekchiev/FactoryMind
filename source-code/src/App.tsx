import type { ReactNode } from "react";
import { FactoryAbout } from "./components/FactoryAbout";
import { Users } from "lucide-react";
import { WorkspaceOnboarding } from "./components/WorkspaceOnboarding";
import { PlatformConsole } from "./components/PlatformConsole";
import { AboutPage } from "./components/AboutPage";
import { AchievementToast, AchievementsPanel } from "./components/Achievements";
import { notePageVisit, setAchievementOwner } from "./lib/achievements";
import { RoleChangeNotice } from "./components/RoleChangeNotice";
import {
  BaselineHistory,
  BaselineProposals,
  CompanyBaselineForm,
  MyBaselineProposals,
} from "./components/CompanyBaselinePanel";
import {
  useCompanyBaseline,
  type CompanyBaseline,
} from "./lib/company-baseline";
import {
  CommandPalette,
  shortcutLabel,
  type Command,
} from "./components/CommandPalette";
import { usePlatformOwner } from "./lib/platform";
import { emptyParsed } from "./domain/onboarding";
import { useFirstRun } from "./lib/first-run";
import { unfold } from "./lib/unfold";
import { alphabetical } from "./lib/choice-order";
import { LoadingMark } from "./components/InteractionMotion";
import { LoadingScreen, SplashFlight } from "./components/SplashFlight";
import { usePaletteMode, usePersonalTheme } from "./lib/personal-appearance";
import { factoryReport } from "./domain/report";
import { useContext } from "react";
import { LocaleContext } from "./i18n/locale";
import { uiLocale } from "./i18n/translate";
import { LanguageSelect } from "./i18n/locale";
import { lazy, Suspense } from "react";
import { PageGuard } from "./components/PageGuard";
const MaintenancePage = lazy(() =>
  import("./components/maintenance/MaintenancePage").then((module) => ({
    default: module.MaintenancePage,
  })),
);
import { MaintenanceBell } from "./components/maintenance/Notifications";
import { EquipmentGate } from "./components/EquipmentGate";
import { Appearance, restoreAppearance } from "./components/Appearance";
import { DangerZone } from "./components/DangerZone";
import { AUTO_DRAFT, readDrafts } from "./lib/shift-drafts";
import { flushSync } from "react-dom";
import { useEffect, useLayoutEffect, useState, useMemo, useRef } from "react";
import { useNavHint } from "./components/NavHint";
import type { User } from "@supabase/supabase-js";
import {
  Factory,
  LayoutDashboard,
  ChartNoAxesCombined,
  Activity,
  FlaskConical,
  CircleDollarSign,
  Database,
  BookOpen,
  Settings2,
  Wrench,
  Search,
  Cpu,
  Palette,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  ChevronsUpDown,
  ClipboardList,
  Ellipsis,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Menu,
  X,
  Download,
  LogOut,
  ShieldCheck,
  LockKeyhole,
  LoaderCircle,
  Plus,
  Sparkles,
  GraduationCap,
  Info,
  FileText,
  SlidersHorizontal,
} from "lucide-react";
import {
  loadHistorical,
  filterDates,
  type Historical,
  type Period,
} from "./domain/data";
import { metrics, diagnostics } from "./domain/analytics";
import { type SimConfig } from "./domain/simulation";
import {
  Overview,
  Analytics,
  Diagnostics,
  DataManager,
  Methodology,
  PageHeading,
} from "./components/HistoricalPages";
import {
  Simulator,
  ScenarioLab,
  FinancePage,
} from "./components/SimulationPages";
import { Panel, Field, Note, download } from "./components/ui";
import { supabase, can, canViewPage, roleLabels, type Role } from "./lib/auth";
import { Brand, Login, PasswordChangeForm } from "./components/AuthForms";
import { CookieSettings } from "./components/Cookies";
import { LegalLink } from "./components/Legal";
import { LEGAL_PAGES } from "./domain/terms";
import {
  MfaChallenge,
  PasswordRecovery,
  TwoFactorSettings,
  useAssurance,
} from "./components/SecurityForms";
import {
  builtinFactories,
  clayFactory,
  readLocalFactories,
  type FactoryProfile,
} from "./domain/factories";
import { FactoryContext } from "./lib/factory-context";
import { ProfileMenu } from "./components/ProfileMenu";
import { FactorySettings } from "./components/FactorySettings";
import { FactoryLayoutEditor } from "./components/FactoryLayoutEditor";
import { BusinessAvatar } from "./components/BusinessAvatar";
import { ProfilePhoto } from "./components/ProfilePhoto";
import { BusinessBranding } from "./components/BusinessBranding";
import { useBusinessBranding } from "./lib/branding";
import { plainMessage } from "./lib/server-messages";
import type { BusinessLogo } from "./domain/branding";
import {
  TrainingPage,
  TrainingCoach,
  useTraining,
} from "./components/Training";
import { PortfolioOverview } from "./components/PortfolioOverview";
import { BusinessWizard } from "./components/BusinessWizard";
import { BusinessTeam } from "./components/BusinessTeam";
import { MissingShifts, ShiftEntry } from "./components/ShiftEntry";
import { LETTER_SENT, WeeklyEmailSwitch } from "./components/WeeklyEmailSwitch";
import { ShiftQr } from "./components/ShiftQr";
import { missingShifts, type WantedShift } from "./domain/manual-entry";
import {
  useBusinesses,
  type Business,
  type OpenBusiness,
} from "./lib/businesses";
import {
  parseBusinessFiles,
  validateBusinessProfileData,
  type BusinessFiles,
} from "./domain/onboarding";
import {
  usePageMotion,
  prefersReducedMotion,
  transitionWorkspace,
  revealFrom,
} from "./lib/motion";
import {
  applyLayout,
  settingsFromProfile,
  readLayoutSettings,
  type LayoutSettings,
} from "./domain/layout";

const nav = [
  { id: "overview", name: "Обзор", hint: "Къде губите най-много и какво да направите", icon: LayoutDashboard, group: "main" },
  { id: "data", name: "Смени", hint: "Въведи смяна и виж записаните", icon: ClipboardList, group: "main" },
  { id: "team", name: "Екип", hint: "Хора, роли и покани", icon: Users, group: "main" },
  { id: "maintenance", name: "Сервиз", hint: "Машини, ремонти и резервни части", icon: Wrench, group: "main" },
  { id: "analytics", name: "Производствен анализ", hint: "Ефективност, качество и загуби", icon: ChartNoAxesCombined, group: "analysis" },
  { id: "diagnostics", name: "Диагностика", hint: "Открий тесните места и причините", icon: Activity, group: "analysis" },
  { id: "finance", name: "Финансов анализ", hint: "Разходи, печалба и възвръщаемост", icon: CircleDollarSign, group: "analysis" },
  { id: "simulator", name: "Фабричен симулатор", hint: "Пусни линията и виж къде засяда", icon: Factory, group: "simulation" },
  { id: "scenarios", name: "Scenario Lab", hint: "Сравни „ами ако“ сценарии", icon: FlaskConical, group: "simulation" },
  { id: "methodology", name: "Методология", hint: "Как смятаме резултатите", icon: BookOpen, group: "help" },
  { id: "training", name: "Първи стъпки", hint: "Кратко въведение стъпка по стъпка", icon: GraduationCap, group: "help" },
  { id: "about", name: "За FactoryMind", hint: "Какво е FactoryMind и за кого е", icon: Info, group: "help" },
];
/** The daily pages stay in sight; the other groups open under „Още“. */
const navGroups = [
  { id: "main", label: "" },
  { id: "analysis", label: "Анализ" },
  { id: "simulation", label: "Симулация" },
  { id: "help", label: "Помощ" },
] as const;
function route() {
  const value = window.location.hash.slice(1).split("?")[0];
  return [...nav.map((n) => n.id), "settings"].includes(value)
    ? value
    : "overview";
}
export default function App() {
  const { language } = useContext(LocaleContext);
  const [page, setPage] = useState(route);
  const [mobile, setMobile] = useState(false);
  // The app always opens with the menu collapsed; expanding lasts for the visit.
  const [navCollapsed, setNavCollapsed] = useState(true);
  // Marks the moment the rail opens or closes, so motion.css plays it only then.
  const [navMotion, setNavMotion] = useState<"expanding" | "collapsing" | null>(
    null,
  );
  const navMotionTimer = useRef<number | undefined>(undefined);
  const toggleNav = () => {
    window.clearTimeout(navMotionTimer.current);
    if (navCollapsed) {
      setNavMotion("expanding");
      setNavCollapsed(false);
      navMotionTimer.current = window.setTimeout(() => setNavMotion(null), 600);
    } else if (navMotion === "collapsing") {
      setNavMotion(null); // a second click while closing keeps it open
    } else if (
      window.matchMedia(
        "(min-width: 761px) and (prefers-reduced-motion: no-preference)",
      ).matches
    ) {
      // The wide layout stays while the rail closes, then switches once at the end.
      setNavMotion("collapsing");
      navMotionTimer.current = window.setTimeout(() => {
        setNavCollapsed(true);
        setNavMotion(null);
      }, 320); // a little past the 0.3s animation, which holds its last frame
    } else setNavCollapsed(true);
  };
  const navHint = useNavHint(navCollapsed);
  const [moreOpen, setMoreOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);
  // The menu mounts only after the session check, so measure it when it does.
  const [navElement, setNavElement] = useState<HTMLElement | null>(null);
  const [navScroll, setNavScroll] = useState({ up: false, down: false });
  const [user, setUser] = useState<User | null>(null);
  const platformOwner = usePlatformOwner(user);
  const [role, setRole] = useState<Role | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [authReady, setAuthReady] = useState(!supabase);
  const [profileReady, setProfileReady] = useState(false);
  const [profileFor, setProfileFor] = useState<string | null>(null);
  const [authError, setAuthError] = useState("");
  // Set when the user arrives from a "forgotten password" link.
  const [recovering, setRecovering] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const assurance = useAssurance(user);
  // The server answers only once the two-factor code is in, so loading waits for it.
  const confirmedId = assurance === "ok" ? user?.id : undefined;
  const businesses = useBusinesses(confirmedId);
  const [wizard, setWizard] = useState(false);
  const factoryOwner = user?.id ?? "reference";
  const [localFactoryState, setLocalFactoryState] = useState(() => ({
    owner: "reference",
    profiles: readLocalFactories("factorymind.factories.reference"),
  }));
  const localFactories = useMemo(
    () =>
      localFactoryState.owner === factoryOwner
        ? localFactoryState.profiles
        : [],
    [localFactoryState, factoryOwner],
  );
  useEffect(() => {
    setLocalFactoryState({
      owner: factoryOwner,
      profiles: readLocalFactories(`factorymind.factories.${factoryOwner}`),
    });
  }, [factoryOwner]);
  const [factoryId, setFactoryId] = useState(
    () => localStorage.getItem("factorymind.active-factory") ?? "heavy-clay",
  );
  const factories = useMemo(
    () => [
      ...businesses.items.map((b) => b.profile),
      ...(!supabase ? builtinFactories : []),
      ...(!supabase ? localFactories : []),
    ],
    [localFactories, businesses.items],
  );
  const baseFactory =
    factories.find((f) => f.id === factoryId) ?? factories[0] ?? clayFactory;
  const activeBusiness = businesses.items.find(
    (b) => b.profile.id === baseFactory.id,
  );
  const openBusiness = activeBusiness?.files
    ? (activeBusiness as OpenBusiness)
    : undefined;
  // The active company's reference point, its history and editors' proposals.
  const companyBaseline = useCompanyBaseline(activeBusiness, businesses);
  const appearanceScope = activeBusiness?.id ?? baseFactory.id;
  const appearanceReady =
    authReady &&
    // Without a role the person is still on the sign-in page, which has its own look.
    (!supabase || (!!user && !!role)) &&
    (!user ||
      (profileReady &&
        profileFor === user.id &&
        businesses.status !== "loading" &&
        (!businesses.items.length || !!activeBusiness)));
  const [theme, setTheme] = usePersonalTheme(
    user?.id,
    appearanceScope,
    appearanceReady,
  );
  // The custom palette has fixed colours, so it decides light or dark itself.
  const paletteMode = usePaletteMode();
  useEffect(() => {
    if (paletteMode && paletteMode !== theme) setTheme(paletteMode);
  }, [paletteMode, theme]);
  useEffect(() => {
    if (appearanceReady) restoreAppearance(user?.id, appearanceScope);
  }, [user?.id, appearanceScope, appearanceReady]);
  const accessRole = activeBusiness?.role ?? role;
  function measureNavScroll() {
    const element = navRef.current;
    if (!element) return;
    const next = {
      up: element.scrollTop > 2,
      down: element.scrollTop + element.clientHeight < element.scrollHeight - 2,
    };
    setNavScroll((current) =>
      current.up === next.up && current.down === next.down ? current : next,
    );
  }
  useEffect(() => {
    const element = navElement;
    if (!element) return;
    const measure = () => measureNavScroll();
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    // Groups open and close, so the content height changes too.
    for (const child of element.children) observer.observe(child);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [navElement, accessRole, mobile, page, moreOpen, navCollapsed]);
  const branding = useBusinessBranding(
    activeBusiness,
    baseFactory.id,
    user?.id,
  );
  const firstRun = useFirstRun(
    user,
    authReady &&
      profileReady &&
      profileFor === user?.id &&
      businesses.status !== "loading" &&
      (!supabase || !!activeBusiness) &&
      !!accessRole &&
      // An operator starts with the shift; the training stays in the menu.
      (!activeBusiness || accessRole !== "operator"),
    () => {
      window.location.hash = "training";
      setPage("training");
    },
  );
  const training = useTraining(
    accessRole,
    `${user?.id ?? "reference"}:${baseFactory.id}`,
    (next, section) => {
      navigate(next);
      setSettingsTarget(section ?? null);
    },
    firstRun.mark,
  );
  // Walking away from the welcome is a "not now" too, or every reload would lead back to it.
  const welcomed = useRef<string>(undefined);
  useEffect(() => {
    if (!firstRun.pending) return;
    if (page === "training") welcomed.current = user?.id;
    else if (welcomed.current === user?.id) firstRun.mark("skipped");
  }, [page]);
  usePageMotion(page, baseFactory.id, user?.id);
  useEffect(() => {
    setAchievementOwner(user?.id ?? null, user?.user_metadata?.factorymind_badges_v1);
  }, [user?.id]);
  useEffect(() => notePageVisit(page), [page, user?.id]);
  // An operator comes to enter a shift, everyone else for the overview.
  const landedFor = useRef("");
  useLayoutEffect(() => {
    if (!user || !activeBusiness || !accessRole || landedFor.current === user.id)
      return;
    landedFor.current = user.id;
    if (accessRole === "operator" && !window.location.hash) {
      window.history.replaceState(null, "", "#data");
      setPage("data");
    }
  }, [user?.id, activeBusiness, accessRole]);
  // Each visit to the simulator or Scenario Lab shows the base-machine notice
  // once; staying on the page and editing values does not.
  const [gateVisit, setGateVisit] = useState(0);
  useEffect(() => setGateVisit((v) => v + 1), [page, factoryId]);
  const [layouts, setLayouts] = useState<Record<string, LayoutSettings>>({});
  const factory = useMemo(
    () =>
      layouts[baseFactory.id]
        ? applyLayout(baseFactory, layouts[baseFactory.id])
        : baseFactory,
    [baseFactory, layouts],
  );
  const [historicalFactoryId, setHistoricalFactoryId] = useState("");
  const historicalSource = useRef("");
  const [settingsTarget, setSettingsTarget] = useState<string | null>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("me");
  const [wanted, setWanted] = useState<{ shift: WantedShift; factory: string }>();
  // Once the page is left it has done its work: the saved shift is not offered again.
  useEffect(() => {
    if (page === "data") return () => setWanted(undefined);
  }, [page]);
  const [skips, setSkips] = useState(0);
  const [historicalData, setHistorical] = useState<Historical | null>(null);
  const [dataError, setDataError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [period, setPeriod] = useState<Period>("after");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterBox = useRef<HTMLDivElement>(null);
  function toggleFilters() {
    if (filtersOpen)
      return unfold(filterBox.current!, false, () => setFiltersOpen(false));
    flushSync(() => setFiltersOpen(true));
    unfold(filterBox.current!, true, () => undefined);
  }
  const [config, setConfig] = useState<SimConfig>(() =>
    structuredClone(factory.baseline),
  );
  /** Name of the scenario opened from Scenario Lab, shown in the simulator. */
  const [scenarioName, setScenarioName] = useState<string | null>(null);
  const layoutStorageKey = `factorymind.layouts.${user?.id ?? "reference"}`;
  useEffect(() => {
    setLayouts(readLayoutSettings(layoutStorageKey, factories));
  }, [layoutStorageKey, factories]);
  async function saveLayout(settings: LayoutSettings) {
    if (!can(accessRole, "layout"))
      throw Error("Необходим е администратор или редактор.");
    const updated = applyLayout(
      baseFactory,
      activeBusiness?.role === "editor"
        ? {
            ...settings,
            product: baseFactory.product,
            lineName: baseFactory.lineName,
          }
        : settings,
    );
    if (activeBusiness) {
      await businesses.save(activeBusiness, {
        ...updated,
        initialLayout:
          baseFactory.initialLayout ?? settingsFromProfile(baseFactory),
      });
      const clean = { ...layouts };
      delete clean[factory.id];
      localStorage.setItem(layoutStorageKey, JSON.stringify(clean));
      setLayouts(clean);
      return;
    }
    const next = { ...layouts, [factory.id]: settings };
    localStorage.setItem(layoutStorageKey, JSON.stringify(next));
    setLayouts(next);
  }
  async function resetLayout() {
    if (!can(accessRole, "layout")) return;
    if (activeBusiness) {
      const initial =
        baseFactory.initialLayout ??
        settingsFromProfile(
          builtinFactories.find(
            (f) =>
              f.id === baseFactory.sourceFactoryId || f.id === baseFactory.id,
          ) ?? baseFactory,
        );
      await businesses.save(
        activeBusiness,
        applyLayout(baseFactory, {
          ...initial,
          product: baseFactory.product,
          lineName: baseFactory.lineName,
        }),
      );
      return;
    }
    const next = { ...layouts };
    delete next[factory.id];
    localStorage.setItem(layoutStorageKey, JSON.stringify(next));
    setLayouts(next);
  }
  useEffect(() => {
    if (
      businesses.items.length &&
      !businesses.items.some((b) => b.profile.id === factoryId)
    )
      setFactoryId(businesses.items[0].profile.id);
  }, [businesses.items]);
  async function createBusiness(profile: FactoryProfile, files: BusinessFiles) {
    if (role !== "administrator" || !businesses.mayCreate)
      throw Error("Необходим е общ администратор за нова фабрика.");
    const b = await businesses.create(profile, files);
    setFactoryId(b.profile.id);
    setWizard(false);
    navigate("overview");
  }
  // A link opens its factory once, so a later choice stays. It is followed while
  // rendering: an effect would first load the data of the previous factory.
  const [linkFollowed, setLinkFollowed] = useState<string | null>(null);
  const linkId = new URLSearchParams(
    window.location.hash.split("?")[1] ?? "",
  ).get("workspace");
  const linked = businesses.items.find((b) => b.id === linkId);
  if (linkId !== linkFollowed && (!linkId || linked)) {
    setLinkFollowed(linkId);
    if (linked) setFactoryId(linked.profile.id);
  }
  const historical =
    historicalFactoryId === factory.id && activeBusiness?.files !== null
      ? historicalData
      : null;
  const selected = historical?.[period];
  // The same lists until the data or the dates change: a new one stops the replay.
  const shifts = useMemo(
    () => (selected ? filterDates(selected.shifts.data, from, to) : []),
    [selected, from, to],
  );
  const stops = useMemo(
    () => (selected ? filterDates(selected.stops.data, from, to) : []),
    [selected, from, to],
  );
  const containsSynthetic = useMemo(
    () =>
      historical
        ? [
            ...historical.before.shifts.data,
            ...historical.before.stops.data,
            ...historical.after.shifts.data,
            ...historical.after.stops.data,
          ].some((row) => row.provenance === "synthetic")
        : false,
    [historical],
  );
  useEffect(() => {
    setConfig(structuredClone(factory.baseline));
    setScenarioName(null);
    setFrom("");
    setTo("");
    setWanted(undefined);
    localStorage.setItem("factorymind.active-factory", factory.id);
  }, [factory]);
  useEffect(() => {
    if (settingsTarget) {
      const target = document.getElementById(settingsTarget);
      const tab = target?.closest<HTMLElement>("[data-settings-tab]")?.dataset
        .settingsTab as SettingsTab | undefined;
      if (tab && tab !== settingsTab) {
        setSettingsTab(tab); // runs again once the section is on the screen
      } else if (target) {
        // Entering shifts starts in the first number that is still missing.
        const missing = [
          ...target.querySelectorAll<HTMLInputElement>(
            ".entry-card.open input[inputmode=decimal], .shift-numbers input",
          ),
        ].find((input) => !input.value);
        (missing ?? target).scrollIntoView({
          behavior: "smooth",
          block: missing ? "center" : "start",
        });
        (missing ?? target).focus({ preventScroll: true });
        setSettingsTarget(null);
      }
    }
  }, [page, settingsTarget, settingsTab, historical]);

  useEffect(() => {
    const listener = () => setPage(route());
    window.addEventListener("hashchange", listener);
    return () => window.removeEventListener("hashchange", listener);
  }, []);
  useEffect(() => {
    let active = true;
    setDataError("");
    // Until a company is open there is no page to show these files on.
    if (supabase && !activeBusiness) return;
    // A save returns the same factory with a new revision: keep the page up
    // while its data reloads, or every open form and message on it is lost.
    const source = `${activeBusiness?.id ?? "reference"}:${factory.id}`;
    if (historicalSource.current !== source) setHistorical(null);
    historicalSource.current = source;
    if (activeBusiness && !activeBusiness.files) {
      businesses.loadFiles(activeBusiness).catch((e) => {
        if (active) setDataError(e.message);
      });
      return () => {
        active = false;
      };
    }
    (openBusiness && Object.keys(openBusiness.files).length
      ? Promise.resolve(parseBusinessFiles(openBusiness.files))
      : activeBusiness?.profile.id.startsWith("firm-")
        ? Promise.resolve({
            before: {
              shifts:
                emptyParsed<Historical["before"]["shifts"]["data"][number]>(),
              stops:
                emptyParsed<Historical["before"]["stops"]["data"][number]>(),
            },
            after: {
              shifts:
                emptyParsed<Historical["after"]["shifts"]["data"][number]>(),
              stops:
                emptyParsed<Historical["after"]["stops"]["data"][number]>(),
            },
          })
        : loadHistorical(baseFactory.datasets)
    )
      .then((value) => {
        validateBusinessProfileData(baseFactory, value);
        if (!active) return;
        if (!value.after.shifts.data.length) setPeriod("before");
        // The skeleton hands over to the content through the workspace transition.
        transitionWorkspace(() =>
          flushSync(() => {
            setHistorical(value);
            setHistoricalFactoryId(factory.id);
          }),
        );
      })
      .catch((e) => {
        if (active) setDataError(e.message);
      });
    return () => {
      active = false;
    };
  }, [attempt, baseFactory, activeBusiness]);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) setAuthError(error.message);
        setUser(data.session?.user ?? null);
        setAuthReady(true);
      })
      .catch((e) => {
        setAuthError(e.message);
        setAuthReady(true);
      });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") setRecovering(false);
      setUser(session?.user ?? null);
      setAuthReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  useEffect(() => {
    setRole(null);
    setProfileReady(false);
    if (!supabase || !user || !confirmedId) return;
    let active = true;
    supabase
      .from("profiles")
      .select("role,display_name")
      .eq("id", user.id)
      .single()
      .then(({ data, error }) => {
        if (!active) return;
        if (
          error ||
          !data ||
          !["operator", "editor", "administrator"].includes(data.role)
        ) {
          if (error) console.error(error);
          setAuthError(
            error && error.code !== "PGRST116"
              ? "Профилът не можа да се зареди. Презаредете страницата."
              : "Профилът ви още няма достъп. Обърнете се към администратора на фирмата.",
          );
          setProfileFor(user.id);
          setProfileReady(true);
          return;
        }
        setRole(data.role as Role);
        setDisplayName(data.display_name);
        setProfileFor(user.id);
        setAuthError("");
        setProfileReady(true);
      });
    return () => {
      active = false;
    };
  }, [confirmedId]);
  function navigate(next: string) {
    if (next === page) {
      setMobile(false);
      return;
    }
    transitionWorkspace(() => {
      window.location.hash = next;
      flushSync(() => {
        setPage(next.split("?")[0]);
        setMobile(false);
      });
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  }
  const commands: Command[] = [
    ...nav
      .filter(
        (n) =>
          canViewPage(accessRole, n.id) && (n.id !== "team" || !!activeBusiness),
      )
      .map((n) => ({
        id: `page-${n.id}`,
        label: n.name,
        group: "Страници",
        icon: n.icon,
        run: () => navigate(n.id),
      })),
    {
      id: "page-settings",
      label: "Настройки",
      group: "Страници",
      hint: "профил, парола, тема",
      icon: Settings2,
      run: () => navigate("settings"),
    },
    ...factory.baseline.machines.map((m, i) => ({
      id: `machine-${m.id}`,
      label: m.name,
      group: "Машини",
      hint: `${String(i + 1).padStart(2, "0")} · паспорт и сервиз`,
      icon: Cpu,
      run: () => navigate(`maintenance?machine=${encodeURIComponent(m.id)}`),
    })),
    ...(paletteMode
      ? []
      : [
          {
            id: "action-theme",
            label: theme === "dark" ? "Светла тема" : "Тъмна тема",
            group: "Действия",
            icon: Palette,
            run: () => setTheme(theme === "dark" ? "light" : "dark"),
          },
        ]),
    {
      id: "action-experiment",
      label: "Нов експеримент",
      group: "Действия",
      hint: "Scenario Lab",
      icon: FlaskConical,
      run: () => navigate("scenarios"),
    },
  ];
  function importFactory(p: FactoryProfile) {
    if (p.source.kind === "measured")
      p = {
        ...p,
        source: {
          ...p.source,
          kind: "user",
          label: "Потребителски данни · непроверен произход",
        },
      };
    if (builtinFactories.some((f) => f.id === p.id))
      throw Error(
        "За нова фабрика използвайте различен id и baseline.factoryId от вградените профили.",
      );
    const next = [...localFactories.filter((f) => f.id !== p.id), p].slice(-10);
    localStorage.setItem(
      `factorymind.factories.${factoryOwner}`,
      JSON.stringify(next),
    );
    setLocalFactoryState({ owner: factoryOwner, profiles: next });
    setFactoryId(p.id);
  }
  async function logout() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      setAuthError("Изходът не успя. Опитайте отново.");
      throw Error("Изходът не успя. Опитайте отново.");
    }
    setUser(null);
    setRole(null);
    setDisplayName("");
    setMobile(false);
  }
  const shiftFile = openBusiness?.files.beforeOee?.text;
  const notEntered = useMemo(() => missingShifts(shiftFile), [shiftFile]);
  if (!authReady)
    return <LoadingScreen>Проверка на сесията…</LoadingScreen>;
  if (supabase && user && assurance === "checking")
    return <LoadingScreen>Проверка на сесията…</LoadingScreen>;
  if (supabase && user && assurance === "needs-code")
    return <MfaChallenge onLogout={() => void logout().catch(() => {})} />;
  // After the code: with two-factor sign-in on, the server refuses a new password before it.
  if (supabase && user && recovering)
    return <PasswordRecovery onDone={() => setRecovering(false)} />;
  if (user && (!profileReady || profileFor !== user.id))
    return <LoadingScreen>Проверка на сесията…</LoadingScreen>;
  if (supabase && (!user || !role))
    return <Login error={authError} user={user} onLogout={logout} />;
  if (supabase && user && businesses.status === "loading")
    return <LoadingScreen>Зареждане на фирмения достъп…</LoadingScreen>;
  if (supabase && user && !activeBusiness && platformOwner === null)
    return <LoadingScreen>Зареждане на фирмения достъп…</LoadingScreen>;
  if (supabase && user && !activeBusiness && platformOwner)
    return <PlatformConsole key={user.id} user={user} logout={logout} />;
  if (supabase && user && !activeBusiness && businesses.status === "error")
    return (
      <main className="workspace-onboarding">
        <Brand />
        <Panel title="Вашето фирмено пространство">
          <Note tone="error">{businesses.error}</Note>
          <div className="button-group">
            <button className="button primary" onClick={() => void businesses.reload()}>
              Опитай отново
            </button>
            <button className="button subtle" onClick={() => void logout()}>
              Изход
            </button>
          </div>
        </Panel>
      </main>
    );
  if (supabase && user && !activeBusiness)
    return (
      <WorkspaceOnboarding
        key={user.id}
        user={user}
        notice={businesses.error}
        reload={businesses.reload}
        logout={logout}
      />
    );
  const isHistorical = ["overview", "analytics", "diagnostics"].includes(page);
  const noShifts =
    !!historical &&
    !historical.before.shifts.data.length &&
    !historical.after.shifts.data.length;
  const canEnterShifts = !!activeBusiness && !!accessRole;
  // Typed while the company waited for approval, or left unfinished.
  const typedShifts =
    noShifts &&
    canEnterShifts &&
    !!user &&
    readDrafts(user.id, activeBusiness.id).some((d) => d.id === AUTO_DRAFT);
  const enterShifts = () => {
    navigate("data");
    setSettingsTarget("shift-entry");
  };
  // shortcut: "we did not work" is remembered on this device only, share it when factories ask.
  const daysOffKey = `factorymind.days-off.${activeBusiness?.id}`;
  const daysOff = localStorage.getItem(daysOffKey) ?? "";
  const missing = notEntered.filter(
    (s) => !daysOff.includes(`${s.date}${s.shift};`),
  );
  const props = historical
    ? { shifts, stops, all: historical, period, onNavigate: navigate }
    : null;
  const trainingInvite = page === "overview" &&
    !training.complete &&
    !training.active && (
              <div className="training-invite">
                <GraduationCap size={22} />
                <div>
                  <strong>За първи път във FactoryMind?</strong>
                  <span>
                    Минете от данните до първата симулация с кратко обучение.
                  </span>
                </div>
                <button
                  className="button subtle"
                  onClick={() => navigate("training")}
                >
                  Първи стъпки <ArrowUpRight size={14} />
                </button>
              </div>
    );
  // Over the charts it filters; on the overview it waits under „Виж подробно“.
  const compared =
    !activeBusiness ||
    (historical?.after.shifts.data.length ?? 0) > 0 ||
    (historical?.after.stops.data.length ?? 0) > 0;
  const datasetLine = (
    <div className="dataset-context">
      {shifts.length
        ? `${openBusiness?.files[`${period}Oee`]?.name ?? factory.datasets[period].oee.split("/").pop()} · ${[shifts[0], shifts[shifts.length - 1]].map((s) => new Date(`${s.date}T00:00:00`).toLocaleDateString(uiLocale(), { dateStyle: "medium" })).join(" – ")}`
        : "Няма смени в избрания период"}
    </div>
  );
  const filterBar = isHistorical && historical && (
    <>
              <div className="filterbar">
                {!compared ? datasetLine : (
                <div className="segmented" aria-label="Избор на набор">
                  <button
                    className={period === "before" ? "active" : ""}
                    onClick={() => {
                      setPeriod("before");
                      setFrom("");
                      setTo("");
                    }}
                  >
                    {factory.datasets.before.label}
                  </button>
                  <button
                    className={period === "after" ? "active" : ""}
                    onClick={() => {
                      setPeriod("after");
                      setFrom("");
                      setTo("");
                    }}
                  >
                    {factory.datasets.after.label}
                  </button>
                </div>
                )}
                <button
                  type="button"
                  className="button subtle filter-toggle"
                  aria-expanded={filtersOpen}
                  onClick={toggleFilters}
                >
                  <SlidersHorizontal size={14} /> Филтри
                  {(from || to) && <span className="filter-dot" />}
                </button>
                <div
                  className={`filter-extra ${filtersOpen ? "open" : ""}`}
                  ref={filterBox}
                >
                <div className="date-filters">
                  <label>
                    <span>От</span>
                    <input
                      type="date"
                      aria-label="Начална дата"
                      value={from}
                      onChange={(e) => setFrom(e.target.value)}
                    />
                  </label>
                  <span className="muted">—</span>
                  <label>
                    <span>До</span>
                    <input
                      type="date"
                      aria-label="Крайна дата"
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                    />
                  </label>
                  {(from || to) && (
                    <button
                      className="icon-button"
                      aria-label="Изчисти датите"
                      onClick={() => {
                        setFrom("");
                        setTo("");
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                <button
                  className="button subtle export-button"
                  onClick={() =>
                    download(
                      "factorymind-historical-report.json",
                      JSON.stringify(
                        {
                          period,
                          from,
                          to,
                          factory: factory.name,
                          provenance: factory.source,
                          dataset: factory.datasets[period].oee,
                          metrics: metrics(shifts),
                          diagnostics: diagnostics(stops),
                        },
                        null,
                        2,
                      ),
                    )
                  }
                >
                  <Download size={14} /> Експорт
                </button>
                <button
                  className="button subtle"
                  onClick={() =>
                    download(
                      `factorymind-report-${factory.id}.html`,
                      factoryReport(
                        factory,
                        shifts,
                        stops,
                        { period: factory.datasets[period].label, from, to },
                        language === "en",
                      ),
                      "text/html;charset=utf-8",
                    )
                  }
                >
                  <FileText size={14} /> Обобщен отчет
                </button>
                </div>
              </div>
              {compared && datasetLine}
    </>
  );
  const simProps = {
    companyBaseline,
    config,
    setConfig: (next: SimConfig) => {
      setConfig(next);
      setScenarioName(null);
    },
    scenarioName,
    openScenario: (next: SimConfig, name: string) => {
      setConfig(next);
      setScenarioName(name);
    },
    workspace:
      activeBusiness?.storage === "cloud"
        ? {
            id: activeBusiness.id,
            isAdmin: activeBusiness.role === "administrator",
          }
        : null,
    onNavigate: (next: string) => {
      navigate(next);
      if (next === "settings") setSettingsTarget("factory-layout");
    },
    role: accessRole,
  };
  return (
    <FactoryContext.Provider value={factory}>
      <div
        className={`app-shell ${navCollapsed ? "nav-collapsed" : ""} ${navMotion ? `nav-${navMotion}` : ""}`}
      >
        <SplashFlight />
        <a
          className="skip-link"
          href="#main-content"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById("main-content")?.focus();
          }}
        >
          Към съдържанието
        </a>
        {mobile && (
          <button
            className="sidebar-backdrop"
            aria-label="Затвори менюто"
            onClick={() => setMobile(false)}
          />
        )}
        {navHint.node}
        <aside className={`sidebar ${mobile ? "open" : ""}`}>
          <Brand />
          <div
            className="workspace factory-switcher"
            title={navCollapsed ? undefined : "Смени фабриката"}
            {...navHint.bind(factory.name, "Смени фабриката")}
          >
            <BusinessAvatar logo={branding.logo} className="workspace-avatar" />
            <div>
              <strong>{factory.name}</strong>
              <small>{factory.product}</small>
            </div>
            <ChevronsUpDown className="switcher-icon" size={15} />
            <select
              aria-label="Избор на фабрика"
              value={factory.id}
              onChange={(e) => {
                setFactoryId(e.target.value);
                setMobile(false);
              }}
            >
              {alphabetical(factories, (f) => f.name).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                  {businesses.items.some((b) => b.profile.id === f.id)
                    ? " · моя фабрика"
                    : f.source.kind === "synthetic"
                      ? " · публично демо"
                      : " · публична референция"}
                </option>
              ))}
            </select>
          </div>
          {role === "administrator" && businesses.mayCreate && (
            <button
              className="new-business-button"
              onClick={() => {
                setMobile(false);
                setWizard(true);
              }}
              {...navHint.bind(
                "Нова фабрика",
                "Създай работно място за своята фабрика",
              )}
            >
              <Plus size={16} />
              <span>Нова фабрика</span>
              <Sparkles size={12} />
            </button>
          )}
          <div
            className={`nav-scroll-wrap ${navScroll.up ? "has-more-above" : ""} ${navScroll.down ? "has-more-below" : ""}`}
          >
            <nav
              ref={(element) => {
                navRef.current = element;
                setNavElement(element);
              }}
              onScroll={measureNavScroll}
              aria-label="Основна навигация"
            >
              {navGroups.map((group) => {
                const main = group.id === "main";
                const items = nav.filter(
                  (n) =>
                    n.group === group.id &&
                    canViewPage(accessRole, n.id) &&
                    (n.id !== "team" || !!activeBusiness),
                );
                if (!items.length) return null;
                // Folded, „Още“ still shows the page that is open.
                const shown = (id: string) => main || moreOpen || id === page;
                return (
                  <div
                    className={`nav-group ${items.some((n) => shown(n.id)) ? "" : "folded"}`}
                    key={group.id}
                  >
                    {!main && (
                      <NavFold shown={moreOpen}>
                        <div className="nav-group-label">{group.label}</div>
                      </NavFold>
                    )}
                    {items.map(({ id, name, hint, icon: Icon }) => (
                      <NavFold key={id} shown={shown(id)}>
                      <button
                        className={`nav-item ${page === id ? "active" : ""}`}
                        onClick={() => navigate(id)}
                        aria-current={page === id ? "page" : undefined}
                        {...navHint.bind(name, hint, page === id)}
                      >
                        <Icon size={18} />
                        <span>{name}</span>
                        {id === "scenarios" && (
                          <span className="nav-new">LAB</span>
                        )}
                      </button>
                      </NavFold>
                    ))}
                    {main && (
                      <button
                        type="button"
                        className="nav-item nav-more"
                        aria-expanded={moreOpen}
                        onClick={() => setMoreOpen(!moreOpen)}
                        {...navHint.bind(
                          "Още",
                          "Анализи, симулатор, Scenario Lab и помощ",
                        )}
                      >
                        <Ellipsis size={18} />
                        <span>Още</span>
                        <ChevronDown size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
            </nav>
            {navScroll.up && (
              <button
                type="button"
                className="nav-scroll-cue nav-scroll-cue-up"
                aria-label={
                  language === "en"
                    ? "Scroll navigation to top"
                    : "Превърти менюто нагоре"
                }
                onClick={() =>
                  navRef.current?.scrollTo({
                    top: 0,
                    behavior: window.matchMedia(
                      "(prefers-reduced-motion: reduce)",
                    ).matches
                      ? "auto"
                      : "smooth",
                  })
                }
              >
                <ChevronUp size={15} />
                <span>
                  {language === "en" ? "Back to top" : "Към началото"}
                </span>
              </button>
            )}
            {navScroll.down && (
              <button
                type="button"
                className="nav-scroll-cue nav-scroll-cue-down"
                aria-label={
                  language === "en"
                    ? "Scroll navigation down"
                    : "Превърти менюто надолу"
                }
                onClick={() => {
                  const element = navRef.current;
                  if (element)
                    element.scrollBy({
                      top: Math.max(
                        180,
                        Math.floor(element.clientHeight * 0.65),
                      ),
                      behavior: window.matchMedia(
                        "(prefers-reduced-motion: reduce)",
                      ).matches
                        ? "auto"
                        : "smooth",
                    });
                }}
              >
                <span>
                  {language === "en" ? "More sections" : "Още секции"}
                </span>
                <ChevronDown size={15} />
              </button>
            )}
          </div>
          <div className="sidebar-bottom">
            <button
              type="button"
              className="nav-item nav-collapse"
              onClick={toggleNav}
              aria-label={navCollapsed ? "Разгъни менюто" : "Свий менюто"}
              {...navHint.bind("Разгъни менюто", "Покажи имената до иконите")}
            >
              {navCollapsed ? (
                <PanelLeftOpen size={18} />
              ) : (
                <PanelLeftClose size={18} />
              )}
              <span>Свий менюто</span>
            </button>
            <button
              className={`nav-item ${page === "settings" ? "active" : ""}`}
              onClick={() => navigate("settings")}
              {...navHint.bind(
                "Настройки",
                "Профил, външен вид и сигурност",
                page === "settings",
              )}
            >
              <Settings2 size={18} />
              <span>Настройки</span>
            </button>
            <button
              className="user-card"
              onClick={() => navigate("settings")}
              {...navHint.bind(
                displayName || "Референтен режим",
                accessRole
                  ? roleLabels[accessRole]
                  : "Без вход · публични данни",
              )}
            >
              <BusinessAvatar logo={branding.logo} className="user-avatar" />
              <span>
                <strong>{displayName || "Референтен режим"}</strong>
                <small>
                  {accessRole
                    ? roleLabels[accessRole]
                    : "Без вход · публични данни"}
                </small>
              </span>
              <ChevronDown size={14} />
            </button>
          </div>
        </aside>
        <div className="main-shell">
          <header className="topbar">
            <div className="breadcrumbs">
              <button
                className="icon-button mobile-menu swap-icon"
                aria-label="Отвори менюто"
                onClick={() => setMobile(!mobile)}
              >
                {mobile ? (
                  <X key="close" size={20} />
                ) : (
                  <Menu key="open" size={20} />
                )}
              </button>
              <span>Работно пространство</span>
              <b>/</b>
              <strong>
                {nav.find((n) => n.id === page)?.name ?? "Настройки"}
              </strong>
            </div>
            <div className="topbar-actions">
              <button
                className="command-trigger"
                aria-label="Бързо търсене"
                onClick={() => setPaletteOpen(true)}
              >
                <Search size={15} />
                <span>Търсене</span>
                <kbd>{shortcutLabel}</kbd>
              </button>
              <span className="research-badge">
                <span className="small-dot" />
                {supabase ? "Свързан профил" : "Референтен режим"}
              </span>
              {!paletteMode && (
                <button
                  className="icon-button swap-icon"
                  aria-label={theme === "dark" ? "Светла тема" : "Тъмна тема"}
                  onClick={(e) =>
                    revealFrom(e, () =>
                      setTheme(theme === "dark" ? "light" : "dark"),
                    )
                  }
                >
                  {theme === "dark" ? (
                    <Sun key="sun" size={18} />
                  ) : (
                    <Moon key="moon" size={18} />
                  )}
                </button>
              )}
              <MaintenanceBell
                workspace={
                  activeBusiness?.storage === "cloud"
                    ? activeBusiness.id
                    : undefined
                }
                onOpen={(address) => navigate(`maintenance?${address}`)}
              />
              <ProfileMenu
                logo={branding.logo}
                name={displayName}
                email={user?.email}
                role={accessRole}
                onSettings={(section) => {
                  navigate("settings");
                  setSettingsTarget(section ?? null);
                }}
                onLogout={logout}
              />
            </div>
          </header>
          <AchievementToast />
          <RoleChangeNotice userId={user?.id ?? null} />
          <CommandPalette
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            commands={commands}
          />
          <main
            data-page={page}
            id="main-content"
            className="main-content"
            tabIndex={-1}
            key={factory.id}
          >
            {isHistorical && noShifts && canEnterShifts && (
              <div className="training-invite">
                <Database size={22} />
                <div>
                  <strong>
                    {typedShifts
                      ? "Смените, които въведохте, ви чакат."
                      : "Фабриката още няма въведени смени."}
                  </strong>
                  <span>
                    {typedShifts
                      ? "Прегледайте ги и ги добавете. Графиките ще се появят веднага."
                      : accessRole === "administrator"
                        ? "Попълнете една смяна или поставете редове от Excel и графиките ще се появят веднага."
                        : "Въведете вашата смяна и графиките ще се появят веднага."}
                  </span>
                </div>
                <button
                  className="button primary"
                  onClick={enterShifts}
                >
                  {typedShifts ? "Към смените" : "Въведи първата смяна"}{" "}
                  <ArrowUpRight size={14} />
                </button>
              </div>
            )}
            {noShifts && trainingInvite}
            {activeBusiness && (
              <div className="business-context">
                <span className="small-dot" />
                {activeBusiness.storage === "local" && (
                  <strong>ЛОКАЛНА ФАБРИКА</strong>
                )}
                <span>{factory.name}</span>
                <span>{accessRole ? roleLabels[accessRole] : "Без вход"}</span>
                {canEnterShifts && !noShifts && page !== "data" && (
                  <button
                    type="button"
                    className="button subtle quick-shift"
                    onClick={enterShifts}
                  >
                    <Plus size={14} /> Добави смяна
                  </button>
                )}
              </div>
            )}
            {firstRun.error && <Note tone="warning">{firstRun.error}</Note>}
            {businesses.error && <Note tone="warning">{businesses.error}</Note>}
            {factory.source.kind !== "synthetic" && containsSynthetic && (
              <Note tone="warning">
                Избраният набор включва синтетични записи. Не ги представяйте
                като реални производствени измервания.
              </Note>
            )}
            {factory.source.kind === "synthetic" && (
              <div data-testid="synthetic-notice">
                <Note tone="warning">
                  <strong>{factory.name} · Синтетична демонстрация.</strong>{" "}
                  Данните и моделът са измислен учебен пример за{" "}
                  {factory.product}, не реални измервания на фирмата.
                </Note>
              </div>
            )}
            {(page === "overview" || page === "data") && (
              <MissingShifts
                shifts={missing}
                onPick={(shift) => {
                  setWanted({ shift: { ...shift }, factory: baseFactory.id });
                  enterShifts();
                }}
                onSkip={() => {
                  localStorage.setItem(
                    daysOffKey,
                    notEntered.map((s) => `${s.date}${s.shift};`).join(""),
                  );
                  setSkips(skips + 1);
                }}
              />
            )}
            {page !== "overview" && filterBar}
            {from && to && from > to && isHistorical && (
              <Note tone="error">
                Началната дата трябва да е преди крайната.
              </Note>
            )}
            {page === "team" ? (
              accessRole === "administrator" && activeBusiness ? (
                <>
                  <PageHeading
                    eyebrow="ХОРА И ДОСТЪП"
                    title="Екип"
                    description="Натиснете човек, за да видите какво може, да смените ролята му или да спрете достъпа му."
                  />
                  <BusinessTeam
                    key={activeBusiness.id}
                    business={activeBusiness}
                    userId={user?.id}
                  />
                  <ShiftQr business={activeBusiness} />
                </>
              ) : (
                <Panel title="Достъп само за администратор на фабриката">
                  <p>Изберете фабрика, в която имате администраторски права.</p>
                </Panel>
              )
            ) : page === "maintenance" ? (
              <PageGuard>
                <Suspense
                  fallback={<p role="status">Зареждане на сервизните записи…</p>}
                >
                  <MaintenancePage business={activeBusiness} userId={user?.id} />
                </Suspense>
              </PageGuard>
            ) : page === "data" &&
              openBusiness &&
              accessRole !== "administrator" ? (
              <ShiftEntry
                key={openBusiness.id}
                business={openBusiness}
                wanted={wanted?.factory === baseFactory.id ? wanted.shift : null}
                onAdd={(shift, again, stop) =>
                  businesses.addShift(openBusiness, shift, again, stop)
                }
              />
            ) : page === "about" ? (
              <AboutPage />
            ) : page === "training" ? (
              <TrainingPage
                training={training}
                role={accessRole}
                firstVisit={firstRun.pending}
                onEnterShifts={
                  noShifts && canEnterShifts
                    ? () => {
                        firstRun.mark("skipped");
                        enterShifts();
                      }
                    : undefined
                }
                onSkip={() => {
                  firstRun.mark("skipped");
                  navigate("overview");
                }}
              />
            ) : dataError ? (
              <Panel title="Данните не се заредиха">
                <Note tone="error">{dataError}</Note>
                <button
                  className="button primary"
                  onClick={() => setAttempt((a) => a + 1)}
                >
                  Опитай отново
                </button>
              </Panel>
            ) : !historical ? (
              <div className="data-loading">
                <LoadingMark />
                <p>Проверяваме историческите данни…</p>
                <div className="skeleton-row">
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
              </div>
            ) : (
              <>
                {page === "overview" && props && (
                  <Overview
                    {...props}
                    canAddStops={!activeBusiness || accessRole === "administrator"}
                    filters={filterBar}
                    filtered={!!(from || to)}
                  />
                )}
                {page === "analytics" && props && <Analytics {...props} />}
                {page === "diagnostics" && props && <Diagnostics {...props} />}
                {!canViewPage(accessRole, page) && (
                  <section className="locked-state">
                    <span className="locked-state-icon" aria-hidden="true">
                      <LockKeyhole size={26} />
                    </span>
                    <h2>Страницата не е достъпна за тази роля</h2>
                    <p className="muted">
                      Тази секция е достъпна само за администратор на избраната
                      фабрика. Ако ви трябва достъп, помолете администратора да
                      промени ролята ви в секция „Екип“.
                    </p>
                    <button
                      className="button primary"
                      onClick={() => navigate("overview")}
                    >
                      Към обзора
                    </button>
                  </section>
                )}
                {page === "data" && canViewPage(accessRole, page) && (
                  <DataManager
                    business={openBusiness}
                    owner={user?.id}
                    onActivate={
                      openBusiness
                        ? (files, source) =>
                            businesses.activateFiles(
                              openBusiness,
                              files,
                              source,
                            )
                        : undefined
                    }
                    files={openBusiness?.files}
                    all={historical}
                    role={accessRole}
                    wanted={wanted?.factory === baseFactory.id ? wanted.shift : null}
                  />
                )}
                {page === "methodology" && <Methodology shifts={props?.shifts ?? []} all={historical} />}
                {page === "simulator" && (
                  // Another number of machines needs a run of its own.
                  <Simulator
                    key={config.machines.map((m) => m.id).join()}
                    {...simProps}
                  />
                )}
                {page === "scenarios" && <ScenarioLab {...simProps} />}
                {page === "finance" && canViewPage(accessRole, page) && (
                  <FinancePage {...simProps} />
                )}
                {page === "settings" && (
                  <Settings
                    tab={settingsTab}
                    setTab={setSettingsTab}
                    about={
                      activeBusiness && (
                        <FactoryAbout
                          key={activeBusiness.id}
                          business={activeBusiness}
                          person={user?.id}
                          onSync={businesses.sync}
                        />
                      )
                    }
                    logo={branding.logo}
                    onSaveLogo={branding.save}
                    logoError={branding.error}
                    factory={factory}
                    onImportFactory={importFactory}
                    onSaveLayout={saveLayout}
                    onResetLayout={resetLayout}
                    business={activeBusiness}
                    companyBaseline={companyBaseline}
                    theme={theme}
                    setTheme={setTheme}
                    paletteMode={paletteMode}
                    user={user}
                    role={accessRole}
                    name={displayName}
                    setName={setDisplayName}
                    onLogout={logout}
                  />
                )}
              </>
            )}
            {page === "overview" && (
              <PortfolioOverview
                businesses={businesses.items}
                active={factory.id}
                onSelect={setFactoryId}
              />
            )}
            {!noShifts && trainingInvite}
            <footer className="app-footer">
              <span>
                <Factory size={13} /> FactoryMind <b>·</b> Simulate. Analyze.
                Optimize.
              </span>
              <span>Изследвайте възможностите. Проверявайте допусканията.</span>
              {LEGAL_PAGES && (
                <span className="legal-links">
                  <LegalLink page="terms">Общи условия</LegalLink>
                  <LegalLink page="privacy">Политика за поверителност</LegalLink>
                </span>
              )}
            </footer>
          </main>
        </div>
      </div>
      <TrainingCoach training={training} page={page} />
      {["simulator", "scenarios"].includes(page) && (
        <EquipmentGate
          key={`${page}.${gateVisit}`}
          config={config}
          workspace={activeBusiness?.id}
          userId={user?.id}
          onSettings={() => {
            navigate("settings");
            setSettingsTarget("factory-layout");
          }}
        />
      )}
      {wizard && (
        <BusinessWizard
          cloud={businesses.status === "cloud"}
          onClose={() => setWizard(false)}
          onCreate={createBusiness}
        />
      )}
    </FactoryContext.Provider>
  );
}
/** A menu row that folds away and back instead of vanishing. */
function NavFold({ shown, children }: { shown: boolean; children: ReactNode }) {
  return (
    <div className={`nav-fold ${shown ? "" : "folded"}`}>
      <div>{children}</div>
    </div>
  );
}
type SettingsTab = "me" | "factory" | "line";
function Settings({
  tab,
  setTab,
  logo,
  onSaveLogo,
  logoError,
  factory,
  onImportFactory,
  onSaveLayout,
  onResetLayout,
  business,
  companyBaseline,
  theme,
  setTheme,
  paletteMode,
  user,
  role,
  name,
  setName,
  onLogout,
  about,
}: {
  tab: SettingsTab;
  setTab: (tab: SettingsTab) => void;
  about?: ReactNode;
  companyBaseline: CompanyBaseline | null;
  logo: BusinessLogo;
  onSaveLogo: (logo: BusinessLogo) => Promise<void>;
  logoError: string;
  factory: FactoryProfile;
  onImportFactory: (p: FactoryProfile) => void;
  onSaveLayout: (settings: LayoutSettings) => void;
  onResetLayout: () => void;
  business?: Business;
  theme: string;
  setTheme: (s: string) => void;
  paletteMode: "light" | "dark" | null;
  user: User | null;
  role: Role | null;
  name: string;
  setName: (s: string) => void;
  onLogout: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(name),
    [message, setMessage] = useState("");
  async function save() {
    if (!supabase || !user) return;
    if (!draft.trim()) return setMessage("Въведете име.");
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: draft.trim() })
      .eq("id", user.id);
    setMessage(error ? plainMessage(error.message) : "Профилът е обновен.");
    if (!error) setName(draft.trim());
  }
  return (
    <>
      <PageHeading
        eyebrow="ВАШЕТО РАБОТНО ПРОСТРАНСТВО"
        title="Настройки"
        description="Вашият профил, фабриката и линията."
      />
      <nav className="segmented settings-tabs" aria-label="Раздели в настройките">
        {(
          [
            ["me", "Моят профил"],
            ["factory", "Фабрика"],
            ["line", "Линия"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className={tab === id ? "active" : ""}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      {/* Hidden, not removed: an unsaved line stays while another tab is open. */}
      <div data-settings-tab="me" hidden={tab !== "me"}>
      <div className="two-columns">
        <Panel title="Визуална среда">
          {/* Not a label: it would name the first button after the second. */}
          <div className="field" role="group" aria-label="Тема">
            <span>Тема</span>
            <div className="segmented">
              <button
                className={theme === "dark" ? "active" : ""}
                aria-pressed={theme === "dark"}
                disabled={paletteMode === "light"}
                onClick={(e) => revealFrom(e, () => setTheme("dark"))}
              >
                <Moon size={14} /> Тъмна
              </button>
              <button
                className={theme === "light" ? "active" : ""}
                aria-pressed={theme === "light"}
                disabled={paletteMode === "dark"}
                onClick={(e) => revealFrom(e, () => setTheme("light"))}
              >
                <Sun size={14} /> Светла
              </button>
            </div>
            {paletteMode && (
              <small className="micro muted">
                {paletteMode === "light"
                  ? "Собствената тема е със светъл фон."
                  : "Собствената тема е с тъмен фон."}{" "}
                За избор между светло и тъмно изберете някоя от готовите
                палитри.
              </small>
            )}
          </div>
          <Field label="Език на интерфейса">
            <LanguageSelect />
          </Field>
        </Panel>
        <Panel id="profile-settings" title="Профил">
          {user && <ProfilePhoto userId={user.id} name={name} />}
          <Field label="Име">
            <input
              value={user ? draft : "Референтен режим"}
              disabled={!user}
              maxLength={120}
              onChange={(e) => setDraft(e.target.value)}
            />
          </Field>
          <div className="stat-row">
            <span>Имейл</span>
            <strong>{user?.email ?? "Без вход"}</strong>
          </div>
          <div className="stat-row">
            <span>Роля</span>
            <strong>{role ? roleLabels[role] : "Публична референция"}</strong>
          </div>
          {user && (
            <div className="button-group">
              <button className="button primary" onClick={save}>
                Запази профила
              </button>
              <button
                className="button subtle"
                onClick={() =>
                  void onLogout().catch(() =>
                    setMessage("Изходът не успя. Опитайте отново."),
                  )
                }
              >
                <LogOut size={15} /> Изход
              </button>
            </div>
          )}
          {message && (
            <Note tone={message === "Профилът е обновен." ? "info" : "error"}>
              {message}
            </Note>
          )}
        </Panel>
      </div>
      {LETTER_SENT && user && business?.role === "administrator" && (
        <WeeklyEmailSwitch userId={user.id} />
      )}
      <Appearance
        theme={theme}
        key={`${user?.id ?? "reference"}:${business?.id ?? factory.id}`}
        owner={user?.id}
        workspace={business?.id ?? factory.id}
      />
      {user && <PasswordChangeForm />}
      {user && <TwoFactorSettings />}
      <AchievementsPanel />
      <CookieSettings />
      </div>
      <div data-settings-tab="factory" hidden={tab !== "factory"}>
      {about}
      {business && (
        <BusinessBranding
          logo={logo}
          editable={can(role, "layout")}
          cloud={business.storage === "cloud"}
          onSave={onSaveLogo}
        />
      )}
      {logoError && <Note tone="warning">{logoError}</Note>}
      <FactorySettings
        allowImport={!business}
        profile={factory}
        role={role}
        onImport={onImportFactory}
      />
      {!supabase && (
      <Panel title="Състояние на системата">
        <div className="stat-row">
          <span>Исторически данни</span>
          <span className="badge success">
            <ShieldCheck size={12} />{" "}
            {factory.source.kind === "synthetic"
              ? "Синтетични демонстрационни данни"
              : factory.source.label}
          </span>
        </div>
        <div className="stat-row">
          <span>Удостоверяване</span>
          <span className="badge amber">Очаква конфигурация</span>
        </div>
        <Note>
            Това е референтен режим без удостоверяване. Достъпни са публичните
            исторически данни и локални симулации. За вход, роли и облачно
            записване задайте VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY,
            изпълнете миграцията и създайте профилите по ръководството.
        </Note>
        <p className="muted micro">
          Изходният код съдържа SQL миграция и RLS правила. Наличието им не
          доказва, че са изпълнени или проверени на облачна база.
        </p>
      </Panel>
      )}
      </div>
      <div data-settings-tab="line" hidden={tab !== "line"}>
      <FactoryLayoutEditor
        workspace={business?.storage === "cloud" ? business.id : undefined}
        cloud={business?.storage === "cloud"}
        profile={factory}
        role={role}
        person={user?.id}
        onSave={onSaveLayout}
        onReset={onResetLayout}
      />
      {companyBaseline && (
        <>
          <BaselineProposals company={companyBaseline} />
          <MyBaselineProposals company={companyBaseline} />
          <CompanyBaselineForm
            company={companyBaseline}
            person={user?.id}
            baseline={factory.baseline}
          />
          <BaselineHistory company={companyBaseline} />
        </>
      )}
      </div>
      {user && tab !== "line" && (
        <DangerZone
          business={business}
          email={user.email ?? ""}
          onLogout={onLogout}
        />
      )}
    </>
  );
}
